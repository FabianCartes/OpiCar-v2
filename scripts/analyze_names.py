import os
from supabase import create_client
from dotenv import load_dotenv

load_dotenv()

supabase_url = os.environ.get("SUPABASE_URL")
supabase_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

supabase = create_client(supabase_url, supabase_key)

brands = ["SUBARU", "AUDI", "MAZDA", "HONDA", "BMW", "TOYOTA", "NISSAN", "CHEVROLET"]

for b in brands:
    res = supabase.table("vehicles").select("id, brand, model, version").eq("brand", b).limit(500).execute()
    data = res.data
    
    unique_models = set(v["model"] for v in data)
    print(f"\n================ BRAND: {b} (Total sampled: {len(data)}) ================")
    print("Distinct Models:", sorted(list(unique_models))[:20])
    
    # Check cases where model is numeric or has underscore or version equals model
    odd_cases = [v for v in data if v['model'].replace('.','').replace('_','').isdigit() or v['model'] == v['version'] or '_' in v['model']]
    if odd_cases:
        print("Sample odd cases:")
        for v in odd_cases[:5]:
            print(f"  Model: '{v['model']}' | Version: '{v['version']}'")
