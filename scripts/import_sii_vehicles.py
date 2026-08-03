"""
Importa el catálogo de vehículos desde el Excel de Tasación Fiscal del SII a Supabase.

Instalación:
    pip install pandas openpyxl supabase python-dotenv

Antes de correrlo:
    1. Ejecuta supabase/schema.sql en el SQL Editor de Supabase (una sola vez).
    2. Define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el .env en la raíz del proyecto.

Uso:
    python scripts/import_sii_vehicles.py scripts/data/liv2026.xlsx
"""

import sys
import os
import re
import pandas as pd
from supabase import create_client
from dotenv import load_dotenv

# Cargar .env desde la raíz del proyecto o directorio actual
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))
load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_ROLE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]

# Año de la publicación del SII que estás importando. Cámbialo cuando reimportes con el archivo del próximo año.
VALUATION_YEAR = 2026

SHEET_VEHICLES = "LIV2026"
SHEET_EQUIPMENT = "Equipamiento Detallado"
BATCH_SIZE = 500

COLUMN_MAP = {
    "Código SII": "sii_code",
    "Año": "year",
    "Tipo": "vehicle_type",
    "Marca": "brand",
    "Modelo": "model",
    "Versión": "version",
    "Puertas": "doors",
    "Cilindrada (CC)": "engine_cc",
    "Potencia (HP)": "horsepower",
    "Combustible": "fuel_type",
    "Transmisión": "transmission",
    "Marchas": "gears",
    "Tracción": "drivetrain",
    "País": "country_origin",
    "Equipamiento": "equipment_codes",
    "Tasación 2026": "fiscal_valuation",
    "Permiso 2026": "circulation_permit",
    "Beneficio Ley 21.505": "ev_benefit_law_21505",
}

INT_FIELDS = ["year", "doors", "engine_cc", "horsepower", "gears"]
NUM_FIELDS = ["fiscal_valuation", "circulation_permit"]


def load_equipment_dictionary(xlsx_path: str) -> dict:
    """Lee la hoja 'Equipamiento Detallado' y arma un diccionario sigla -> descripción."""
    raw = pd.read_excel(xlsx_path, sheet_name=SHEET_EQUIPMENT, header=None)

    header_row = None
    for i, row in raw.iterrows():
        if str(row[0]).strip().lower() == "siglas":
            header_row = i
            break
    if header_row is None:
        raise ValueError(
            f"No encontré el encabezado 'Siglas' en la hoja '{SHEET_EQUIPMENT}'. "
            "Revisa si el nombre de la columna cambió."
        )

    data = raw.iloc[header_row + 1:, [0, 1]].copy()
    data.columns = ["sigla", "descripcion"]
    data = data.dropna(subset=["sigla"])
    return dict(zip(data["sigla"].astype(str).str.strip(), data["descripcion"].astype(str).str.strip()))


def decode_equipment(raw: str, dictionary: dict) -> list:
    """
    Convierte el string de siglas de la columna 'Equipamiento' en una lista de descripciones legibles.
    """
    if not raw or not isinstance(raw, str):
        return []
    parts = re.split(r"[-,\s]+", raw.strip())
    return [dictionary.get(p, p) for p in parts if p]


def clean_row(row: dict, equipment_dict: dict) -> dict:
    mapped = {}
    for source, target in COLUMN_MAP.items():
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

    raw_equipment = mapped.pop("equipment_codes", None)
    mapped["equipment_codes"] = raw_equipment
    mapped["equipment"] = decode_equipment(raw_equipment, equipment_dict)
    mapped["valuation_year"] = VALUATION_YEAR

    return mapped


def main(xlsx_path: str):
    print("Leyendo diccionario de equipamiento...")
    equipment_dict = load_equipment_dictionary(xlsx_path)
    print(f"  {len(equipment_dict)} siglas cargadas.")

    print(f"Leyendo hoja de vehículos ({SHEET_VEHICLES})...")
    raw = pd.read_excel(xlsx_path, sheet_name=SHEET_VEHICLES, header=None)
    
    header_row = None
    for i, row in raw.iterrows():
        row_values = [str(val).strip() for val in row.values if pd.notna(val)]
        if any("digo SII" in val for val in row_values):
            header_row = i
            break

    if header_row is None:
        raise ValueError(f"No se encontró la fila de encabezados en la hoja '{SHEET_VEHICLES}'.")

    df = raw.iloc[header_row + 1:].copy()
    df.columns = [str(col).strip() for col in raw.iloc[header_row].values]
    print(f"  {len(df)} filas encontradas.")

    missing_cols = [c for c in COLUMN_MAP if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Estas columnas no aparecen en el Excel: {missing_cols}")

    supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    rows = df.to_dict(orient="records")
    total = len(rows)
    processed = 0

    for i in range(0, total, BATCH_SIZE):
        batch = rows[i:i + BATCH_SIZE]
        payload = [clean_row(r, equipment_dict) for r in batch]
        supabase.table("vehicles").upsert(payload, on_conflict="sii_code,year").execute()
        processed += len(batch)
        print(f"  {processed}/{total} filas procesadas...")

    print("Importación completa.")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        default_excel = os.path.join(os.path.dirname(__file__), "data", "liv2026.xlsx")
        if os.path.exists(default_excel):
            xlsx_path = default_excel
        else:
            print("Uso: python scripts/import_sii_vehicles.py ruta/al/archivo.xlsx")
            sys.exit(1)
    else:
        xlsx_path = sys.argv[1]
        
    main(xlsx_path)
