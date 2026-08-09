"""
Importación ordenada y deduplicada de tasaciones históricas del SII (2025, 2024, 2023, 2022).
Garantiza que NO se inserten registros duplicados y limpia/formatea los nombres de marca y modelo.

Uso:
    python scripts/import_all_sii_historical.py
"""

import sys
import os
import re
import pandas as pd
from supabase import create_client
from dotenv import load_dotenv

if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')

# Cargar variables de entorno
root_env = os.path.join(os.path.dirname(__file__), "..", ".env")
load_dotenv(dotenv_path=root_env)
load_dotenv(dotenv_path=".env")

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("❌ Error: Faltan credenciales de Supabase en .env")
    sys.exit(1)

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
BATCH_SIZE = 500

INT_FIELDS = ["year", "doors", "engine_cc", "horsepower", "gears"]
NUM_FIELDS = ["fiscal_valuation", "circulation_permit"]


def load_equipment_dictionary(xlsx_path: str) -> dict:
    """Lee la hoja 'Equipamiento Detallado' o 'EQUIPAMIENTO DETALLADO' y devuelve el diccionario sigla -> descripción."""
    wb = pd.ExcelFile(xlsx_path)
    eq_sheet = [s for s in wb.sheet_names if "equipamiento" in s.lower()]
    if not eq_sheet:
        return {}

    raw = pd.read_excel(xlsx_path, sheet_name=eq_sheet[0], header=None)
    header_row = None
    for i, row in raw.iterrows():
        if str(row[0]).strip().lower() in ["siglas", "sigla"]:
            header_row = i
            break
    if header_row is None:
        return {}

    data = raw.iloc[header_row + 1:, [0, 1]].copy()
    data.columns = ["sigla", "descripcion"]
    data = data.dropna(subset=["sigla"])
    return dict(zip(data["sigla"].astype(str).str.strip(), data["descripcion"].astype(str).str.strip()))


def decode_equipment(raw: str, dictionary: dict) -> list:
    """Decodifica string de siglas de equipamiento a descripciones legibles."""
    if not raw or not isinstance(raw, str):
        return []
    parts = re.split(r"[-,\s]+", raw.strip())
    return [dictionary.get(p, p) for p in parts if p]


def clean_row(row: dict, equipment_dict: dict, col_map: dict, valuation_year: int) -> dict:
    mapped = {}
    for source, target in col_map.items():
        val = row.get(source)
        if pd.isna(val):
            mapped[target] = None
        elif target in INT_FIELDS:
            try:
                mapped[target] = int(val)
            except (ValueError, TypeError):
                mapped[target] = None
        elif target in NUM_FIELDS:
            try:
                mapped[target] = float(val)
            except (ValueError, TypeError):
                mapped[target] = None
        else:
            val_str = str(val).strip()
            mapped[target] = val_str if val_str else None

    # Formateo y limpieza de marca y modelo
    if mapped.get("brand"):
        mapped["brand"] = mapped["brand"].strip().upper()

    if mapped.get("model"):
        # Limpiar guiones bajos innecesarios y formatear modelo
        mapped["model"] = mapped["model"].strip().upper().replace("_", " ").strip()

    raw_equipment = mapped.pop("equipment_codes", None)
    mapped["equipment_codes"] = raw_equipment
    mapped["equipment"] = decode_equipment(raw_equipment, equipment_dict)
    mapped["valuation_year"] = valuation_year

    return mapped


def main():
    print("🔍 Cargando claves existentes (sii_code, year) en Supabase para evitar duplicados...")
    existing_keys = set()
    offset = 0
    limit = 1000

    while True:
        res = supabase.table("vehicles").select("sii_code, year").range(offset, offset + limit - 1).execute()
        data = res.data
        if not data:
            break
        for r in data:
            if r.get("sii_code") and r.get("year"):
                existing_keys.add(f"{r['sii_code'].strip().upper()}::{r['year']}")
        offset += limit
        if offset % 10000 == 0:
            print(f"  ...cargadas {len(existing_keys)} claves de la base de datos")

    initial_count = len(existing_keys)
    print(f"✅ BD Actual: {initial_count} registros únicos en Supabase.\n")

    data_dir = os.path.join("scripts", "data")
    files_to_process = [
        ("liv2025.xlsx", 2025, "LIV2025"),
        ("liv2024.xlsx", 2024, "LIV2024"),
        ("liv2023.xlsx", 2023, "LIV2023"),
        ("liv2022.xlsx", 2022, "LIV2022"),
    ]

    total_added = 0

    for fname, val_year, sheet_name in files_to_process:
        fpath = os.path.join(data_dir, fname)
        if not os.path.exists(fpath):
            print(f"⚠️ Archivo no encontrado: {fname}")
            continue

        print(f"📂 Procesando {fname} (Tasación {val_year})...")
        equipment_dict = load_equipment_dictionary(fpath)

        raw = pd.read_excel(fpath, sheet_name=sheet_name, header=None)
        header_row = None
        for i, row in raw.iterrows():
            row_values = [str(val).strip() for val in row.values if pd.notna(val)]
            if any("digo SII" in val for val in row_values):
                header_row = i
                break

        if header_row is None:
            print(f"  ❌ No se encontró encabezado de columnas en {sheet_name}.")
            continue

        df = raw.iloc[header_row + 1:].copy()
        df.columns = [str(col).strip() for col in raw.iloc[header_row].values]

        col_map = {}
        for col in df.columns:
            c_low = col.lower()
            if "digo sii" in c_low:
                col_map[col] = "sii_code"
            elif c_low == "año":
                col_map[col] = "year"
            elif c_low == "tipo":
                col_map[col] = "vehicle_type"
            elif c_low == "marca":
                col_map[col] = "brand"
            elif c_low == "modelo":
                col_map[col] = "model"
            elif c_low == "versión" or c_low == "version":
                col_map[col] = "version"
            elif c_low == "puertas":
                col_map[col] = "doors"
            elif "cilindrada" in c_low:
                col_map[col] = "engine_cc"
            elif "potencia" in c_low:
                col_map[col] = "horsepower"
            elif c_low == "combustible":
                col_map[col] = "fuel_type"
            elif "transmisi" in c_low:
                col_map[col] = "transmission"
            elif c_low == "marchas":
                col_map[col] = "gears"
            elif "tracci" in c_low:
                col_map[col] = "drivetrain"
            elif "país" in c_low or "pais" in c_low:
                col_map[col] = "country_origin"
            elif "equipamiento" in c_low:
                col_map[col] = "equipment_codes"
            elif "tasaci" in c_low:
                col_map[col] = "fiscal_valuation"
            elif "permiso" in c_low:
                col_map[col] = "circulation_permit"
            elif "ley 21.505" in c_low or "beneficio" in c_low:
                col_map[col] = "ev_benefit_law_21505"

        rows = df.to_dict(orient="records")
        new_payload = []

        for r in rows:
            mapped_row = clean_row(r, equipment_dict, col_map, val_year)
            sii = mapped_row.get("sii_code")
            yr = mapped_row.get("year")

            if not sii or not yr:
                continue

            key = f"{sii.strip().upper()}::{yr}"
            if key not in existing_keys:
                existing_keys.add(key)
                new_payload.append(mapped_row)

        print(f"  ✨ {len(new_payload)} autos NUEVOS encontrados para insertar.")

        if new_payload:
            inserted = 0
            for i in range(0, len(new_payload), BATCH_SIZE):
                batch = new_payload[i:i + BATCH_SIZE]
                supabase.table("vehicles").insert(batch).execute()
                inserted += len(batch)
                print(f"    ...insertados {inserted}/{len(new_payload)} registros")
            total_added += inserted

    print(f"\n🎉 ¡Proceso finalizado con éxito!")
    print(f"   Autos iniciales en BD: {initial_count}")
    print(f"   Autos nuevos insertados: {total_added}")
    print(f"   Total acumulado final en Supabase: {initial_count + total_added}")


if __name__ == "__main__":
    main()
