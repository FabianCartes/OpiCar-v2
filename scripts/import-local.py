"""Importación reproducible del Excel SII. Sólo permite el Supabase local."""
import json
import os
import re
import sys
import urllib.request
from pathlib import Path
from openpyxl import load_workbook

URL = os.environ["LOCAL_SUPABASE_URL"]
if URL != "http://127.0.0.1:54321":
    raise RuntimeError("Esta herramienta sólo escribe en Supabase local.")
KEY = os.environ["LOCAL_SUPABASE_KEY"]
MAPPING = {
    "Código SII": "sii_code", "Año": "year", "Tipo": "vehicle_type", "Marca": "brand",
    "Modelo": "model", "Versión": "version", "Puertas": "doors", "Cilindrada (CC)": "engine_cc",
    "Potencia (HP)": "horsepower", "Combustible": "fuel_type", "Transmisión": "transmission",
    "Marchas": "gears", "Tracción": "drivetrain", "País": "country_origin", "Equipamiento": "equipment_codes",
    "Beneficio Ley 21.505": "ev_benefit_law_21505",
}
INTS = {"year", "doors", "engine_cc", "horsepower", "gears"}

def main(path):
    publication = int(re.search(r"(20\d{2})", path.name).group(1))
    workbook = load_workbook(path, read_only=True, data_only=True)
    sheet = next(workbook[name] for name in workbook.sheetnames if "liv" in name.lower())
    equipment = {}
    for name in workbook.sheetnames:
        if "equipamiento" not in name.lower():
            continue
        for row in workbook[name].iter_rows(values_only=True):
            if len(row) > 1 and row[0] and row[1]:
                equipment[str(row[0]).strip()] = str(row[1]).strip()
    mapping = {**MAPPING, f"Tasación {publication}": "fiscal_valuation", f"Permiso {publication}": "circulation_permit"}
    headers = None
    batch = {}
    count = 0
    def flush():
        if not batch:
            return
        payload = json.dumps(list(batch.values()), ensure_ascii=False, allow_nan=False).encode("utf-8")
        request = urllib.request.Request(URL + "/rest/v1/vehicles?on_conflict=sii_code,year", data=payload, method="POST",
            headers={"apikey": KEY, "Authorization": "Bearer "+KEY, "Content-Type": "application/json", "Prefer": "resolution=merge-duplicates,return=minimal"})
        with urllib.request.urlopen(request, timeout=120) as response:
            if response.status not in (200, 201, 204):
                raise RuntimeError(f"Error importando lote: HTTP {response.status}")
        batch.clear()
    for values in sheet.iter_rows(values_only=True):
        if headers is None:
            if any("digo SII" in str(value) for value in values):
                headers = [str(value).strip() for value in values]
                if not {"Código SII", "Año", "Marca", "Modelo"}.issubset(headers):
                    raise ValueError("Faltan columnas obligatorias.")
            continue
        source = dict(zip(headers, values))
        if not source.get("Código SII") or not source.get("Año"):
            continue
        record = {"valuation_year": publication}
        for label, target in mapping.items():
            value = source.get(label)
            if value is None or value == "":
                record[target] = None
            elif target in INTS:
                try:
                    record[target] = int(value)
                except (TypeError, ValueError):
                    record[target] = None
            elif target in ("fiscal_valuation", "circulation_permit"):
                record[target] = float(value)
            else:
                record[target] = str(value).strip()
        if not all(record.get(key) for key in ("sii_code", "year", "brand", "model")):
            continue
        record["brand"] = record["brand"].upper()
        record["model"] = record["model"].upper()
        record["equipment"] = [equipment.get(code, code) for code in re.split(r"[-,\s]+", record.get("equipment_codes") or "") if code]
        batch[(record["sii_code"], record["year"])] = record
        count += 1
        if len(batch) >= 500:
            flush()
            if count % 10000 == 0:
                print(f"{path.name}: {count} filas", flush=True)
    flush()
    workbook.close()
    if headers is None:
        raise ValueError("No se encontró el encabezado del catálogo.")
    print(f"{path.name}: {count} filas procesadas en Supabase local.", flush=True)

for argument in sys.argv[1:] or ["scripts/data/liv2026.xlsx"]:
    main(Path(argument))
