"""
Busca en Wikimedia Commons fotos candidatas para cada combinación única de
marca+modelo en tu catálogo, y arma una cola de revisión. NO publica nada
directo en vehicles — eso es un paso manual aparte, a propósito.

Instalación:
    pip install requests supabase python-dotenv

Antes de correrlo:
    1. Ejecuta image_review_queue_schema.sql en el SQL Editor de Supabase.
    2. Define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en tu .env.

Uso:
    python vehicle_images_commons.py buscar     -> arma la cola de revisión
    python vehicle_images_commons.py html       -> genera el archivo review.html local para revisión visual
    python vehicle_images_commons.py aplicar    -> aplica las aprobadas a vehicles
"""

import sys
import os
import time
import html
from html.parser import HTMLParser
import requests
from supabase import create_client
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL") or os.environ.get("EXPO_PUBLIC_SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("EXPO_PUBLIC_SUPABASE_ANON_KEY")

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "OpiCar/1.0 (proyecto personal de catálogo automotriz - contacto@opicar.cl)"
CANDIDATES_PER_MODEL = 5
DELAY_BETWEEN_REQUESTS = 1.2  # segundos, para respetar límites de la API pública de Wikimedia


def search_commons_images(query: str, limit: int = CANDIDATES_PER_MODEL) -> list[dict]:
    """Busca archivos de imagen en Commons que coincidan con el texto de búsqueda."""
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrsearch": f"{query} filetype:bitmap",
        "gsrnamespace": 6,  # namespace de archivos
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|extmetadata",
        "iiurlwidth": 800,
    }
    resp = requests.get(COMMONS_API, params=params, headers={"User-Agent": USER_AGENT}, timeout=20)
    resp.raise_for_status()
    data = resp.json()
    pages = data.get("query", {}).get("pages", {})

    results = []
    for page in pages.values():
        infos = page.get("imageinfo", [{}])
        if not infos:
            continue
        info = infos[0]
        meta = info.get("extmetadata", {})
        results.append({
            "title": page.get("title"),
            "url": info.get("thumburl") or info.get("url"),
            "source_page": info.get("descriptionurl"),
            "credit": (meta.get("Artist", {}).get("value", "") or meta.get("Credit", {}).get("value", "") or "Wikimedia Commons")[:200],
            "license": meta.get("LicenseShortName", {}).get("value", ""),
            "license_url": meta.get("LicenseUrl", {}).get("value", ""),
        })
    return results


def get_distinct_brand_models(supabase) -> list[tuple[str, str]]:
    """Trae TODAS las combinaciones únicas de marca+modelo desde vehicles (paginando la BD)."""
    seen = set()
    pairs = []
    page_size = 1000
    p = 0
    while True:
        result = supabase.table("vehicles").select("brand, model").range(p * page_size, (p + 1) * page_size - 1).execute()
        if not result.data:
            break
        for row in result.data:
            key = (row["brand"], row["model"])
            if key not in seen:
                seen.add(key)
                pairs.append(key)
        if len(result.data) < page_size:
            break
        p += 1
    return pairs


def get_existing_queue_keys(supabase) -> set[tuple[str, str]]:
    """Obtiene las claves (brand, model) que ya están guardadas en la cola de revisión."""
    existing = set()
    page_size = 1000
    p = 0
    while True:
        res = supabase.table("image_review_queue").select("brand, model").range(p * page_size, (p + 1) * page_size - 1).execute()
        if not res.data:
            break
        for row in res.data:
            existing.add((row["brand"], row["model"]))
        if len(res.data) < page_size:
            break
        p += 1
    return existing


def build_review_queue():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        print("Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY deben estar definidos en .env", flush=True)
        sys.exit(1)

    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    all_pairs = get_distinct_brand_models(supabase)
    existing_keys = get_existing_queue_keys(supabase)

    # Filtrar solo las parejas que aún no están en la cola de revisión
    pairs_to_process = [p for p in all_pairs if p not in existing_keys]

    print(f"Total combinaciones marca+modelo en la BD: {len(all_pairs)}", flush=True)
    print(f"Ya procesadas previamente en la cola: {len(existing_keys)}", flush=True)
    print(f"Pendientes por buscar en Wikimedia Commons: {len(pairs_to_process)}", flush=True)

    if not pairs_to_process:
        print("\n[OK] ¡Todos los modelos de la base de datos ya están en la cola de revisión!", flush=True)
        print("Ejecuta 'python vehicle_images_commons.py html' para generar la vista previa visual.", flush=True)
        return

    found, empty = 0, 0
    for i, (brand, model) in enumerate(pairs_to_process, start=1):
        query = f"{brand} {model}"
        try:
            candidates = search_commons_images(query)
        except requests.RequestException as e:
            print(f"  [{i}/{len(pairs_to_process)}] Error buscando '{query}': {e}", flush=True)
            time.sleep(DELAY_BETWEEN_REQUESTS)
            continue

        if candidates:
            found += 1
            supabase.table("image_review_queue").upsert({
                "brand": brand,
                "model": model,
                "candidates": candidates,
                "status": "pending",
            }, on_conflict="brand,model").execute()
        else:
            empty += 1

        if i % 10 == 0 or i == len(pairs_to_process):
            print(f"  [{i}/{len(pairs_to_process)}] procesados — {found} con candidatas, {empty} sin resultados", flush=True)

        time.sleep(DELAY_BETWEEN_REQUESTS)

    print(f"\n[OK] Proceso completado.", flush=True)
    print(f"Total procesados en este lote: {len(pairs_to_process)}", flush=True)
    print(f"  - Con fotos candidatas: {found}", flush=True)
    print(f"  - Sin resultados en Commons: {empty}", flush=True)
    print("\nEjecuta 'python vehicle_images_commons.py html' para generar la vista previa visual.", flush=True)


def generate_review_html():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        print("Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY deben estar definidos en .env", flush=True)
        sys.exit(1)

    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    
    rows = []
    page_size = 1000
    p = 0
    while True:
        resp = supabase.table("image_review_queue").select("*").eq("status", "pending").order("brand").order("model").range(p * page_size, (p + 1) * page_size - 1).execute()
        if not resp.data:
            break
        rows.extend(resp.data)
        if len(resp.data) < page_size:
            break
        p += 1

    if not rows:
        print("No hay elementos pendientes en image_review_queue.", flush=True)
        return

    html_content = f"""<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>OpiCar - Cola de Revisión de Imágenes</title>
    <style>
        :root {{
            --bg-color: #0A0A0A;
            --card-bg: #141414;
            --border-color: #262626;
            --accent-color: #E6192E;
            --text-primary: #F9F9F9;
            --text-secondary: #A7A7A7;
        }}
        body {{
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background-color: var(--bg-color);
            color: var(--text-primary);
            margin: 0;
            padding: 24px;
        }}
        header {{
            margin-bottom: 24px;
            padding-bottom: 16px;
            border-bottom: 1px solid var(--border-color);
        }}
        h1 {{
            color: var(--text-primary);
            font-size: 24px;
            margin: 0 0 8px 0;
        }}
        p.subtitle {{
            color: var(--text-secondary);
            font-size: 14px;
            margin: 0;
        }}
        .badge {{
            background-color: rgba(230, 25, 46, 0.2);
            color: var(--accent-color);
            border: 1px solid var(--accent-color);
            padding: 2px 8px;
            border-radius: 12px;
            font-weight: bold;
            font-size: 12px;
        }}
        .model-card {{
            background-color: var(--card-bg);
            border: 1px solid var(--border-color);
            border-radius: 16px;
            padding: 20px;
            margin-bottom: 24px;
        }}
        .model-title {{
            font-size: 18px;
            font-weight: bold;
            margin-bottom: 16px;
            color: var(--text-primary);
            display: flex;
            align-items: center;
            gap: 12px;
        }}
        .candidates-grid {{
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
            gap: 16px;
        }}
        .candidate-card {{
            background-color: #1A1A1A;
            border: 1px solid var(--border-color);
            border-radius: 12px;
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }}
        .image-container {{
            width: 100%;
            height: 160px;
            background-color: #000000;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
        }}
        .image-container img {{
            width: 100%;
            height: 100%;
            object-fit: cover;
        }}
        .candidate-info {{
            padding: 12px;
            display: flex;
            flex-direction: column;
            flex-grow: 1;
            justify-content: space-between;
        }}
        .meta-text {{
            font-size: 11px;
            color: var(--text-secondary);
            margin-bottom: 12px;
            line-height: 1.4;
            max-height: 60px;
            overflow: hidden;
        }}
        .btn-copy {{
            background-color: var(--accent-color);
            color: #FFFFFF;
            border: none;
            border-radius: 8px;
            padding: 8px 12px;
            font-size: 12px;
            font-weight: bold;
            cursor: pointer;
            width: 100%;
            transition: opacity 0.2s;
        }}
        .btn-copy:hover {{
            opacity: 0.85;
        }}
        .btn-copy.copied {{
            background-color: #10B981;
        }}
    </style>
</head>
<body>
    <header>
        <h1>🏎️ OpiCar — Cola de Revisión de Fotos ({len(rows)} Modelos Pendientes)</h1>
        <p class="subtitle">Revisa visualmente las fotos candidatas extraídas de Wikimedia Commons. Copia la URL e información deseada para actualizar el registro en Supabase <span class="badge">image_review_queue</span>.</p>
    </header>

    <div id="models-list">
"""

    for row in rows:
        brand = html.escape(row.get("brand", ""), quote=True)
        model = html.escape(row.get("model", ""), quote=True)
        candidates = row.get("candidates", [])

        html_content += f"""
        <div class="model-card">
            <div class="model-title">
                <span>{brand} {model}</span>
                <span class="badge">{len(candidates)} candidatas</span>
            </div>
            <div class="candidates-grid">
        """

        for idx, cand in enumerate(candidates, start=1):
            url = html.escape(cand.get("url", ""), quote=True)
            credit = html.escape(cand.get("credit", "") or "", quote=True)
            license_name = html.escape(cand.get("license", ""), quote=True)
            source_page = html.escape(cand.get("source_page", ""), quote=True)

            html_content += f"""
                <div class="candidate-card">
                    <div class="image-container">
                        <img src="{url}" alt="{brand} {model}" loading="lazy" onerror="this.src='https://via.placeholder.com/400x300?text=Error+Cargando+Imagen'">
                    </div>
                    <div class="candidate-info">
                        <div class="meta-text">
                            <strong>Crédito:</strong> {credit or 'Sin crédito'}<br>
                            <strong>Licencia:</strong> {license_name or 'N/A'}<br>
                            {f'<a href="{source_page}" target="_blank" style="color:#38B000">Ver página en Commons</a>' if source_page else ''}
                        </div>
                        <button class="btn-copy" data-url="{url}" data-credit="{credit}" onclick="copyToClipboard(this.dataset.url, this.dataset.credit, this)">Copiar URL</button>
                    </div>
                </div>
            """

        html_content += """
            </div>
        </div>
        """

    html_content += """
    </div>

    <script>
        function copyToClipboard(url, credit, btn) {
            navigator.clipboard.writeText(url).then(() => {
                const origText = btn.innerText;
                btn.innerText = '¡Copiado!';
                btn.classList.add('copied');
                setTimeout(() => {
                    btn.innerText = origText;
                    btn.classList.remove('copied');
                }, 2000);
            }).catch(err => {
                alert('URL: ' + url);
            });
        }
    </script>
</body>
</html>
"""

    output_path = os.path.join(os.getcwd(), "review.html")
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html_content)

    print(f"[OK] Archivo HTML generado exitosamente en: {output_path}")
    print("Puedes abrirlo en tu navegador para revisar visualmente las fotos candidatas.")


def upload_to_cloudinary_if_needed(brand: str, model: str, url: str) -> str:
    if not url or "res.cloudinary.com" in url:
        return url
    cloud_name = os.environ.get("CLOUDINARY_CLOUD_NAME")
    api_key = os.environ.get("CLOUDINARY_API_KEY")
    api_secret = os.environ.get("CLOUDINARY_API_SECRET")
    if not cloud_name or not api_key or not api_secret:
        return url
    try:
        import io, re
        from PIL import Image
        import cloudinary, cloudinary.uploader
        cloudinary.config(cloud_name=cloud_name, api_key=api_key, api_secret=api_secret, secure=True)
        clean_url = url.split("?")[0]
        resp = requests.get(clean_url, headers={"User-Agent": "OpiCar/1.0 (contacto@opicar.cl)"}, timeout=12)
        if resp.status_code == 200:
            img = Image.open(io.BytesIO(resp.content))
            if img.mode != 'RGB':
                img = img.convert('RGB')
            max_w = 600
            if img.width > max_w:
                h = int(max_w * (img.height / img.width))
                img = img.resize((max_w, h), Image.Resampling.LANCZOS)
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=80, optimize=True)
            buf.seek(0)
            pub_id = re.sub(r'_+', '_', re.sub(r'[^a-zA-Z0-9_]', '_', f"{brand}_{model}".strip().lower()))
            res = cloudinary.uploader.upload(buf, folder="opicar_catalog", public_id=pub_id, overwrite=True, resource_type="image")
            c_url = res.get("secure_url")
            print(f"  [CLOUDINARY OK] {brand} {model} -> {c_url}", flush=True)
            return c_url
    except Exception as e:
        print(f"  [WARN Cloudinary] {e}", flush=True)
    return url

def apply_approved_images():
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        print("Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY deben estar definidos en .env")
        sys.exit(1)

    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    approved = supabase.table("image_review_queue").select("*").eq("status", "approved").execute()

    if not approved.data:
        print("No hay filas aprobadas todavía en image_review_queue. Revisa la tabla en Supabase primero.")
        return

    total_updated = 0
    for row in approved.data:
        if not row.get("approved_url"):
            print(f"  Saltando {row['brand']} {row['model']}: falta approved_url.")
            continue

        candidate = next((item for item in row.get("candidates", []) if item.get("url") == row["approved_url"]), {})
        source_url = row.get("approved_source_url") or candidate.get("source_page")
        license_name = row.get("approved_license") or candidate.get("license")
        license_url = row.get("approved_license_url") or candidate.get("license_url")
        credit = row.get("approved_credit") or candidate.get("credit")
        if not source_url or not license_name or not credit:
            print(f"  Revisar atribución de {row['brand']} {row['model']}: faltan autor, fuente o licencia. No se publica.")
            continue

        c_url = upload_to_cloudinary_if_needed(row["brand"], row["model"], row["approved_url"])

        # Actualizar queue si cambió la URL
        if c_url != row["approved_url"]:
            supabase.table("image_review_queue").update({"approved_url": c_url}).eq("id", row["id"]).execute()

        result = supabase.table("vehicles").update({
            "image_url": c_url,
            "image_credit": credit,
            "image_source_url": source_url,
            "image_license": license_name,
            "image_license_url": license_url,
            "image_changes": row.get("image_changes") or ("Copia alojada y redimensionada" if c_url != row["approved_url"] else None),
        }).eq("brand", row["brand"]).eq("model", row["model"]).execute()

        rows_affected = len(result.data) if result.data else 0
        total_updated += rows_affected
        print(f"  Aplicado a {row['brand']} {row['model']}: {rows_affected} variantes actualizadas en vehicles.")

    print(f"\n[OK] Proceso completado. Total de filas actualizadas en 'vehicles': {total_updated}")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("buscar", "html", "aplicar"):
        print("Uso: python vehicle_images_commons.py buscar|html|aplicar")
        sys.exit(1)

    cmd = sys.argv[1]
    if cmd == "buscar":
        build_review_queue()
    elif cmd == "html":
        generate_review_html()
    else:
        apply_approved_images()
