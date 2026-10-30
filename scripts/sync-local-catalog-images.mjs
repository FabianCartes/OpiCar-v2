// Recupera metadatos públicos de fotos, sin subir imágenes ni modificar el remoto.
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import path from 'node:path';
import {localConfig} from './local-config.mjs';
localConfig(); // Rechaza destinos distintos del Supabase local de desarrollo.
const folder=process.argv[2];
if(!folder) throw new Error('Indica el directorio de un backup generado por backup-remote.mjs.');
const manifest=JSON.parse(readFileSync(path.join(folder,'manifest.json'),'utf8'));
if(!manifest.projectHost?.endsWith('.supabase.co')) throw new Error('Backup sin identificación del proyecto.');
const rows=JSON.parse(readFileSync(path.join(folder,'vehicles.json'),'utf8'))
  .filter(row=>typeof row.image_url==='string' && row.image_url.startsWith('https://'))
  .map(row=>({sii_code:row.sii_code,year:row.year,image_url:row.image_url,image_credit:row.image_credit||null}));
const payload=JSON.stringify(rows);
let delimiter;
do { delimiter='$opicar_'+randomBytes(12).toString('hex')+'$'; } while(payload.includes(delimiter));
const sql=`begin;
create temporary table recovered_photos as
select * from jsonb_to_recordset(${delimiter}${payload}${delimiter}::jsonb)
  as photos(sii_code text,year integer,image_url text,image_credit text);
with changed as (
  update public.vehicles v set image_url=p.image_url,image_credit=p.image_credit,updated_at=now()
  from recovered_photos p where v.sii_code=p.sii_code and v.year=p.year
    and (v.image_url is distinct from p.image_url or v.image_credit is distinct from p.image_credit)
  returning v.id
) select count(*) as recovered_variants from changed;
commit;`;
const result=spawnSync('docker',['exec','-i','supabase_db_OpiCar-v2','psql','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],{input:sql,encoding:'utf8',maxBuffer:1024*1024});
if(result.status!==0) throw new Error(result.stderr || 'No se pudieron recuperar las fotos locales.');
const count=Number(result.stdout.split(/\r?\n/).find(line=>/^\d+$/.test(line)));
const summary={checkedAt:new Date().toISOString(),sourceProject:manifest.projectHost,destination:'Supabase local',sourcePhotos:rows.length,recoveredVariants:count,remoteWritesPerformed:false,uploadsPerformed:false};
writeFileSync('docs/audits/2026-10-29/evidence/local-photos-recovered.json',JSON.stringify(summary,null,2)+'\n');
console.log(summary);
