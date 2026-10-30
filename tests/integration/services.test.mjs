import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { integrationConfig } from './config.mjs';
const require = createRequire(new URL('../../apps/mobile/package.json', import.meta.url));
const {createClient} = require('@supabase/supabase-js');
const config = integrationConfig();
const options = {auth:{persistSession:false,autoRefreshToken:false}};
const admin = createClient(config.API_URL,config.SERVICE_ROLE_KEY,options);
const anon = createClient(config.API_URL,config.ANON_KEY,options);
const ok = result => { assert.equal(result.error,null,result.error?.message); return result.data; };

test('Servicios '+config.environment+': catálogo completo, permisos y persistencia', async t => {
  const brand = 'ZZTEST-'+randomUUID().slice(0,8).toUpperCase();
  const users = [];
  try {
    for(let i=0;i<2;i++) {
      const password = randomUUID()+'aA1!';
      const email = randomUUID()+'@example.test';
      const {user} = ok(await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:'Prueba local'}}));
      const client = createClient(config.API_URL,config.ANON_KEY,options);
      ok(await client.auth.signInWithPassword({email,password}));
      users.push({id:user.id,client});
    }
    const [owner,other] = users;
    const rows = Array.from({length:2105},(_,i)=>({sii_code:brand+i,brand,model:'MODELO '+String(i).padStart(4,'0'),year:i%2?2025:2026,valuation_year:2026,engine_cc:1600,fuel_type:'Bencina',transmission:'Mecánica',vehicle_type:'Sedan'}));
    for(let i=0;i<rows.length;i+=500) ok(await admin.from('vehicles').insert(rows.slice(i,i+500)));
    const grouped = ok(await anon.rpc('get_grouped_vehicles',{p_filters:{brands:[brand]},p_page:1,p_limit:12,p_sort:'catalog'}));
    const first = grouped.groupedModels[0];
    await t.test('catálogo cuenta más de 2000 modelos y pagina en servidor',()=>{
      assert.equal(grouped.totalModels,2105);assert.equal(grouped.groupedModels.length,12);assert.equal(grouped.hasMore,true);
    });
    await t.test('última página no pierde modelos',async()=>{
      const last = ok(await anon.rpc('get_grouped_vehicles',{p_filters:{brands:[brand]},p_page:176,p_limit:12,p_sort:'catalog'}));
      assert.equal(last.groupedModels.length,5);assert.equal(last.hasMore,false);
    });
    await t.test('filtro año y modelo exacto',async()=>{
      const filtered = ok(await anon.rpc('get_grouped_vehicles',{p_filters:{brands:[brand],year:2025,model:'MODELO 0001'}}));
      assert.equal(filtered.totalModels,1);assert.equal(filtered.groupedModels[0].minYear,2025);
      const wrongYear = ok(await anon.rpc('get_grouped_vehicles',{p_filters:{brands:[brand],year:2026,model:'MODELO 0001'}}));
      assert.equal(wrongYear.totalModels,0);
    });
    await t.test('variantes por identidad estable y marcas',async()=>{
      const variants = ok(await anon.rpc('get_model_variants',{p_model_id:first.modelId,p_brand:'Otra etiqueta',p_model:'Nombre comercial transformado'}));
      assert.equal(variants.length,1);assert.equal(variants[0].model_id,first.modelId);
      assert.equal(ok(await anon.rpc('model_display',{brand:'PORSCHE',model:'GT3'})),'911 GT3');
      const brands = ok(await anon.rpc('get_vehicle_brands'));assert.ok(brands.some(row=>row.brand===brand));
    });
    await t.test('reseña única aun cambiando a otra variante del mismo modelo',async()=>{
      const variant=ok(await admin.from('vehicles').insert({...rows[0],sii_code:brand+'EXTRA',year:2024}).select().single());
      const review=ok(await owner.client.from('reviews').insert({vehicle_id:variant.id,user_id:owner.id,rating:3,body:'Otra variante.'}).select().single());
      assert.equal((await owner.client.from('reviews').insert({vehicle_id:first.id,user_id:owner.id,rating:4,body:'Mismo modelo.'})).error?.code,'23505');
      ok(await owner.client.from('reviews').delete().eq('id',review.id));
    });
    await t.test('perfil editable sin permitir convertirse en administrador',async()=>{
      ok(await owner.client.from('profiles').update({display_name:'Nombre actualizado'}).eq('id',owner.id).select().single());
      assert.ok((await owner.client.from('profiles').update({is_admin:true}).eq('id',owner.id)).error);
      assert.equal(ok(await admin.from('profiles').select('is_admin').eq('id',owner.id).single()).is_admin,false);
    });
    let review;
    await t.test('crear reseña y rechazar duplicados por modelo',async()=>{
      review = ok(await owner.client.from('reviews').insert({vehicle_id:first.id,user_id:owner.id,rating:4,body:'Opinión local comprobada.'}).select().single());
      assert.equal((await owner.client.from('reviews').insert({vehicle_id:first.id,user_id:owner.id,rating:5,body:'Duplicada'})).error?.code,'23505');
      assert.ok((await owner.client.from('reviews').update({likes_count:100}).eq('id',review.id)).error);
    });
    await t.test('likes de reseñas atómicos y contador protegido',async()=>{
      assert.equal(ok(await other.client.rpc('toggle_review_like',{p_review_id:review.id})),true);
      assert.equal(ok(await anon.from('reviews').select('likes_count').eq('id',review.id).single()).likes_count,1);
      assert.equal(ok(await other.client.rpc('toggle_review_like',{p_review_id:review.id})),false);
    });
    await t.test('resúmenes sólo escribibles por servidor e invalidados al editar',async()=>{
      assert.ok((await owner.client.from('ai_summaries').insert({vehicle_id:first.id,pros:[],cons:[],verdict:'Falso'})).error);
      ok(await admin.from('ai_summaries').insert({vehicle_id:first.id,pros:[],cons:[],verdict:'Caché de prueba'}));
      ok(await owner.client.from('reviews').update({body:'Opinión editada.'}).eq('id',review.id));
      assert.equal(ok(await anon.from('ai_summaries').select('id').eq('vehicle_id',first.id)).length,0);
    });
    await t.test('favoritos persisten y son privados',async()=>{
      assert.equal(ok(await owner.client.rpc('toggle_favorite',{p_brand:brand,p_model:first.model})),true);
      assert.equal(ok(await owner.client.from('user_favorites').select()).length,1);
      assert.equal(ok(await other.client.from('user_favorites').select()).length,0);
      assert.equal(ok(await owner.client.rpc('toggle_favorite',{p_brand:brand,p_model:first.model})),false);
    });
    let pkg;
    const items=[{brand,model:first.model},{brand,model:grouped.groupedModels[1].model}];
    await t.test('paquetes privados no visibles para otro usuario',async()=>{
      pkg=ok(await owner.client.from('vehicle_packages').insert({user_id:owner.id,title:'Privado',items,is_public:false}).select().single());
      assert.equal(ok(await other.client.from('vehicle_packages').select().eq('id',pkg.id)).length,0);
      assert.ok((await other.client.rpc('toggle_package_like',{target_package_id:pkg.id})).error);
    });
    await t.test('likes de paquetes consultan estado real del servidor',async()=>{
      ok(await owner.client.from('vehicle_packages').update({is_public:true}).eq('id',pkg.id));
      const a=ok(await other.client.rpc('toggle_package_like',{target_package_id:pkg.id}))[0];
      assert.equal(a.liked,true);assert.equal(a.likes_count,1);
      const b=ok(await other.client.rpc('toggle_package_like',{target_package_id:pkg.id}))[0];
      assert.equal(b.liked,false);assert.equal(b.likes_count,0);
      assert.ok((await owner.client.from('vehicle_packages').update({likes_count:100}).eq('id',pkg.id)).error);
    });
    await t.test('límite de dos paquetes en servidor',async()=>{
      ok(await owner.client.from('vehicle_packages').insert({user_id:owner.id,title:'Segundo',items}));
      assert.ok((await owner.client.from('vehicle_packages').insert({user_id:owner.id,title:'Tercero',items})).error);
    });
    await t.test('avatar: propietario puede subir, otro usuario no puede reemplazarlo',async()=>{
      const path=owner.id+'/test.png';const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=','base64');
      ok(await owner.client.storage.from('avatars').upload(path,png,{contentType:'image/png'}));
      assert.ok((await other.client.storage.from('avatars').upload(path,png,{contentType:'image/png',upsert:true})).error);
      ok(await owner.client.storage.from('avatars').remove([path]));
    });
    await t.test('reportes sólo moderables por administrador',async()=>{
      const report=ok(await other.client.from('review_reports').insert({review_id:review.id,user_id:other.id,reason:'Prueba'}).select().single());
      assert.equal(ok(await other.client.from('review_reports').update({status:'dismissed'}).eq('id',report.id).select()).length,0);
      ok(await admin.from('profiles').update({is_admin:true}).eq('id',owner.id));
      assert.equal(ok(await owner.client.from('review_reports').update({status:'dismissed'}).eq('id',report.id).select()).length,1);
    });
    await t.test('presupuesto IA sólo consumible por servidor y limitado por usuario',async()=>{
      assert.ok((await owner.client.rpc('consume_ai_budget',{p_user_id:owner.id})).error);
      for(let i=0;i<5;i++) assert.equal(ok(await admin.rpc('consume_ai_budget',{p_user_id:owner.id})),true);
      assert.equal(ok(await admin.rpc('consume_ai_budget',{p_user_id:owner.id})),false);
    });
    await t.test('verificación OTP de una cuenta local',async()=>{
      const email=randomUUID()+'@example.test';
      const data=ok(await admin.auth.admin.generateLink({type:'signup',email,password:randomUUID()+'A1!'}));
      users.push({id:data.user.id});
      const client=createClient(config.API_URL,config.ANON_KEY,options);
      const session=ok(await client.auth.verifyOtp({email,token:data.properties.email_otp,type:'signup'}));
      assert.equal(session.user.id,data.user.id);assert.ok(session.session);
    });
    await t.test('corregir el modelo de una variante mantiene sus reseñas asociadas',async()=>{
      const vehicle=ok(await admin.from('vehicles').insert({...rows[0],sii_code:brand+'RENAME',model:'CONSISTENCIA A'}).select().single());
      const review=ok(await owner.client.from('reviews').insert({vehicle_id:vehicle.id,user_id:owner.id,rating:4,body:'Experiencia de la variante.'}).select().single());
      const changed=ok(await admin.from('vehicles').update({model:'CONSISTENCIA B'}).eq('id',vehicle.id).select().single());
      assert.notEqual(changed.model_id,vehicle.model_id);
      assert.equal(ok(await admin.from('reviews').select('model_id').eq('id',review.id).single()).model_id,changed.model_id);
    });
    await t.test('una fusión con reseñas duplicadas se rechaza sin borrar opiniones',async()=>{
      const a=ok(await admin.from('vehicles').insert({...rows[0],sii_code:brand+'MERGE-A',model:'FUSION A'}).select().single());
      const b=ok(await admin.from('vehicles').insert({...rows[0],sii_code:brand+'MERGE-B',model:'FUSION B'}).select().single());
      const one=ok(await owner.client.from('reviews').insert({vehicle_id:a.id,user_id:owner.id,rating:3,body:'Primera opinión.'}).select().single());
      const two=ok(await owner.client.from('reviews').insert({vehicle_id:b.id,user_id:owner.id,rating:5,body:'Segunda opinión.'}).select().single());
      assert.equal((await admin.from('vehicles').update({model:'FUSION A'}).eq('id',b.id)).error?.code,'23505');
      assert.equal(ok(await admin.from('reviews').select('id').in('id',[one.id,two.id])).length,2);
      assert.equal(ok(await admin.from('vehicles').select('model').eq('id',b.id).single()).model,'FUSION B');
    });
  } finally {
    const failures=[];
    for(const user of users) {
      const storage=await admin.storage.from('avatars').remove([user.id+'/test.png']);
      if(storage.error) failures.push('avatar: '+storage.error.message);
      const auth=await admin.auth.admin.deleteUser(user.id);
      if(auth.error) failures.push('cuenta: '+auth.error.message);
    }
    for(const table of ['vehicles','vehicle_models']) {
      const result=await admin.from(table).delete().eq('brand',brand);
      if(result.error) failures.push(table+': '+result.error.message);
    }
    assert.deepEqual(failures,[],'La limpieza de los datos de prueba debe completarse.');
  }
});
