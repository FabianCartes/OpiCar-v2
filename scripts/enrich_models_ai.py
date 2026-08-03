import os
import json
import sys
import requests
from supabase import create_client
from dotenv import load_dotenv

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

load_dotenv()
load_dotenv('apps/mobile/.env')

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
gemini_key = os.environ.get("EXPO_PUBLIC_GEMINI_API_KEY")

if not supabase_url or not supabase_key:
    print("Error: Faltan credenciales de Supabase en .env")
    exit(1)

if not gemini_key:
    print("Error: Falta EXPO_PUBLIC_GEMINI_API_KEY en apps/mobile/.env")
    exit(1)

supabase = create_client(supabase_url, supabase_key)

def fetch_obscure_models():
    """
    Busca modelos en la base de datos que parezcan códigos, números o abreviaciones.
    """
    res = supabase.table("vehicles").select("id, brand, model, version, year, engine_cc, fuel_type").limit(10000).execute()
    data = res.data

    obscure_map = {}
    for v in data:
        brand = v["brand"].strip().upper()
        model = v["model"].strip().upper()
        version = (v["version"] or "").strip()
        year = v["year"]

        key = f"{brand}::{model}"

        clean_mod = model.replace(".", "").replace("_", "").replace("-", "")
        if (clean_mod.isdigit() or len(model) <= 3 or "_" in model or (" " not in model and not model.isalpha())) and key not in obscure_map:
            obscure_map[key] = {
                "brand": brand,
                "model": model,
                "sample_version": version,
                "sample_year": year,
                "sample_cc": v.get("engine_cc")
            }

    return list(obscure_map.values())

def enrich_models_with_gemini(models_batch):
    prompt_lines = [
        "Eres un analista experto en el mercado automotriz en Chile.",
        "Te entrego una lista de vehículos cuyos nombres de modelo vienen como códigos crudos del SII.",
        "Tu tarea es devolver el nombre comercial verdadero y más conocido por los conductores para cada uno.",
        "",
        "LISTA DE VEHÍCULOS A ANALIZAR:"
    ]

    for idx, m in enumerate(models_batch, 1):
        prompt_lines.append(
            f"{idx}. ID: {m['brand']}::{m['model']} | Marca: {m['brand']} | Modelo SII: {m['model']} | Versión muestra: {m['sample_version']} | Año: {m['sample_year']} | Motor: {m['sample_cc']} cc"
        )

    prompt_lines.extend([
        "",
        "REGLA DE RESPUESTA:",
        "Devuelve ÚNICAMENTE un objeto JSON válido (sin código markdown ni explicaciones adicionales) donde cada clave sea el ID exacto (MARCA::MODELO) y el valor sea el Nombre Comercial Reconocido.",
        "Ejemplo:",
        "{",
        '  "SUBARU::J10": "Justy J10",',
        '  "CHEVROLET::APACHE-10": "Apache C10",',
        '  "BMW::116": "Serie 1 116i"',
        "}"
    ])

    prompt = "\n".join(prompt_lines)
    models_to_try = ["gemini-2.5-flash", "gemini-2.0-flash-lite", "gemini-2.0-flash"]
    raw_text = ""

    for model_name in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={gemini_key}"
        try:
            response = requests.post(
                url,
                headers={"Content-Type": "application/json"},
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=30
            )

            if response.status_code == 200:
                json_data = response.json()
                raw_text = json_data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
                if raw_text:
                    break
        except Exception:
            pass

    if not raw_text:
        return {}

    try:
        cleaned_text = raw_text.replace("```json", "").replace("```", "").strip()
        return json.loads(cleaned_text)
    except Exception as e:
        print(f"Error parseando respuesta de Gemini: {e}")
        return {}

def update_model_mappings_file(new_mappings):
    mapping_file = os.path.join("apps", "mobile", "src", "utils", "modelMappings.ts")

    print(f"\n💾 Guardando resultados en {mapping_file}...")
    
    grouped_by_brand = {}
    for key, commercial_name in new_mappings.items():
        if "::" in key:
            brand, raw_model = key.split("::", 1)
            clean_name = commercial_name
            if clean_name.upper().startswith(brand + " "):
                clean_name = clean_name[len(brand) + 1:].strip()

            if brand not in grouped_by_brand:
                grouped_by_brand[brand] = {}
            grouped_by_brand[brand][raw_model] = clean_name

    lines = [
        "/**",
        " * Diccionario de mapeo comercial para convertir nombres de modelo técnicos del SII",
        " * a los nombres comerciales más conocidos y reconocidos por el público.",
        " * Enriquecido automáticamente con Gemini AI 2.5 Flash.",
        " */",
        "",
        "export const BRAND_MODEL_MAPPINGS: Record<string, Record<string, string>> = {"
    ]

    for brand, models in sorted(grouped_by_brand.items()):
        escaped_brand = brand.replace("'", "\\'")
        lines.append(f"  '{escaped_brand}': {{")
        for raw_m, comm_m in sorted(models.items()):
            escaped_m = raw_m.replace("'", "\\'")
            escaped_comm = comm_m.replace("'", "\\'")
            lines.append(f"    '{escaped_m}': '{escaped_comm}',")
        lines.append("  },")

    lines.extend([
        "};",
        "",
        "/**",
        " * Normaliza el nombre del modelo usando el diccionario comercial si existe",
        " */",
        "export function getMappedModelName(brand: string, model: string): string | null {",
        "  if (!brand || !model) return null;",
        "  const upperBrand = brand.trim().toUpperCase();",
        "  const upperModel = model.trim().toUpperCase().replace(/_/g, ' ');",
        "",
        "  const brandMappings = BRAND_MODEL_MAPPINGS[upperBrand];",
        "  if (brandMappings) {",
        "    if (brandMappings[upperModel]) {",
        "      return brandMappings[upperModel];",
        "    }",
        "    const noSpaceModel = upperModel.replace(/\\s+/g, '');",
        "    if (brandMappings[noSpaceModel]) {",
        "      return brandMappings[noSpaceModel];",
        "    }",
        "  }",
        "",
        "  return null;",
        "}",
        ""
    ])

    with open(mapping_file, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"🎉 Se guardaron {len(new_mappings)} modelos comerciales enriquecidos en modelMappings.ts.")

def main():
    print("Escaneando la base de datos de vehículos en Supabase...")
    obscure = fetch_obscure_models()
    print(f"Se encontraron {len(obscure)} modelos candidatos para enriquecer con IA.")

    if not obscure:
        print("No hay modelos pendientes de enriquecer.")
        return

    batch_size = 20
    enriched_results = {}

    for i in range(0, min(len(obscure), 40), batch_size):
        batch = obscure[i:i + batch_size]
        print(f"Enviando lote {i//batch_size + 1} ({len(batch)} modelos) a Gemini 2.5 Flash...")
        res = enrich_models_with_gemini(batch)
        enriched_results.update(res)

    print("\nRESULTADOS ENRIQUECIDOS OBTENIDOS POR GEMINI IA:")
    print(json.dumps(enriched_results, indent=2, ensure_ascii=False))

    update_model_mappings_file(enriched_results)

if __name__ == "__main__":
    main()
