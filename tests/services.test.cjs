const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {load,database}=require('./helpers.cjs');
const service=(name,db)=>load('apps/mobile/src/services/'+name+'.ts',db)[name];
const item={brand:'TOYOTA',model:'YARIS'};
const items=[item,{brand:'TOYOTA',model:'COROLLA'}];
const denied={code:'42501',message:'permission denied'};
test('un error del servidor no crea un paquete local ficticio',async()=>{
  const db=database({},()=>({data:null,error:denied}));
  const result=await service('packageService',db).createPackage('u','Nombre','Conjunto','',items,true);
  assert.equal(result.packageItem,null);assert.ok(result.error);
  assert.ok(db.calls.some(call=>call.action==='insert'));
});
test('actualizar o eliminar sin filas afectadas informa fracaso',async()=>{
  const db=database({},q=>({data:q.one?null:[],error:null}));
  const packages=service('packageService',db);
  assert.ok((await packages.updatePackage('p','u','Conjunto','',items,true)).error);
  assert.equal(await packages.deletePackage('p','u'),false);
});
test('paquetes privados de otro usuario no aparecen aunque una respuesta los incluya',async()=>{
  const db=database({vehicle_packages:[{id:'private',user_id:'other',is_public:false,items}],package_likes:[]});
  assert.equal((await service('packageService',db).getPublicPackages('me')).length,0);
});
test('un fallo de lectura de paquetes se propaga',async()=>{
  await assert.rejects(()=>service('packageService',database({},()=>({data:null,error:denied}))).getPublicPackages());
});
test('los likes de paquetes usan la respuesta autoritativa del servidor',async()=>{
  const db=database();db.rpc=async()=>({data:[{liked:false,likes_count:7}],error:null});
  const result=await service('packageService',db).toggleLikePackage('p','u');
  assert.equal(result.liked,false);assert.equal(result.newCount,7);assert.equal(result.error,null);
});
test('favoritos rechazados no confirman el guardado',async()=>{
  const db=database();db.rpc=async()=>({data:null,error:denied});
  await assert.rejects(()=>service('favoriteService',db).toggleFavorite('u','TOYOTA','YARIS'));
});
test('favoritos desconocidos no abren el primer resultado ajeno',async()=>{
  const db=database({user_favorites:[{vehicle_brand:'TOYOTA',vehicle_model:'NO EXISTE'}]});
  db.rpc=async()=>({data:{groupedModels:[],totalModels:0,hasMore:false},error:null});
  assert.equal((await service('favoriteService',db).getFavoriteGroupedModels('u')).length,0);
});
test('catálogo envía el año y nombre exacto sin reconstruir modelos desde una muestra',async()=>{
  const db=database();let args;
  db.rpc=async(name,input)=>{args=input;return {data:{groupedModels:[],totalModels:8900,hasMore:true},error:null};};
  const result=await service('vehicleService',db).getGroupedVehicles({year:2023,model:'911 GT3',brand:'PORSCHE',page:2});
  assert.equal(args.p_filters.year,2023);assert.equal(args.p_filters.model,'911 GT3');assert.equal(args.p_page,2);assert.equal(result.totalModels,8900);
});
test('el catálogo no convierte un servidor caído en lista vacía',async()=>{
  const db=database();db.rpc=async()=>({data:null,error:denied});
  await assert.rejects(()=>service('vehicleService',db).getGroupedVehicles());
});
test('la caché se invalida y peticiones simultáneas se deduplican',async()=>{
  const db=database();let calls=0;db.rpc=async()=>{calls++;return {data:{groupedModels:[],totalModels:calls,hasMore:false},error:null};};
  const vehicles=service('vehicleService',db);
  await Promise.all([vehicles.getGroupedVehicles(),vehicles.getGroupedVehicles()]);
  assert.equal(calls,1);await vehicles.getGroupedVehicles();assert.equal(calls,1);
  vehicles.invalidateCache();await vehicles.getGroupedVehicles();assert.equal(calls,2);
});
test('paginación sigue leyendo aunque max_rows del servidor sea menor que la página solicitada',async()=>{
  const {fetchAllRows}=load('apps/mobile/src/lib/pagination.ts',database());
  const rows=Array.from({length:1234},(_,id)=>({id}));
  const result=await fetchAllRows((from)=>Promise.resolve({data:rows.slice(from,from+37),error:null}),'Error');
  assert.equal(result.length,1234);assert.equal(result.at(-1).id,1233);
});
test('reseñas paginadas y sus likes no se truncanan a 1000 registros',async()=>{
  const rows=Array.from({length:1205},(_,i)=>({id:String(i),vehicle_id:'v',user_id:'other',rating:4,body:'Opinión',created_at:'2026-01-01',likes_count:0}));
  const db=database({reviews:rows,review_likes:[]},q=>q.table==='reviews'?{data:rows.slice(q.start,Math.min(q.end+1,q.start+100)),error:null}:undefined);
  assert.equal((await service('reviewService',db).getReviewsByVehicleIds(['v'])).length,1205);
});
test('un rechazo de reseñas no se muestra como ausencia de opiniones',async()=>{
  await assert.rejects(()=>service('reviewService',database({},()=>({data:null,error:denied}))).getReviewsByVehicleIds(['v']));
});
test('ediciones sin cambiar el número de opiniones invalidan la huella',()=>{
  const {reviewFingerprint}=load('apps/mobile/src/utils/reviewFingerprint.ts',database());
  const a=[{id:'1',rating:3,body:'Antes'}];const b=[{id:'1',rating:3,body:'Después'}];
  assert.notEqual(reviewFingerprint(a),reviewFingerprint(b));
  assert.equal(reviewFingerprint(a),reviewFingerprint([...a].reverse()));
});
test('la ficha de respaldo no inventa motor, transmisión ni fiabilidad',async()=>{
  const db=database({ai_summaries:[]});
  const result=await service('geminiService',db).getOrGenerateAISummary({id:'v',brand:'Marca',model:'Modelo'},[]);
  const text=JSON.stringify(result).toLowerCase();
  assert.equal(result.source,'unavailable');assert.ok(!text.includes('1600'));assert.ok(!text.includes('manual'));assert.ok(!text.includes('confiable'));
});
test('IA desactivada no genera peticiones de pago ni escribe resúmenes desde el cliente',async()=>{
  const db=database({ai_summaries:[]});db.functions={invoke:()=>{throw Error('No debe generar');}};
  const result=await service('geminiService',db).getOrGenerateAISummary({id:'v',engine_cc:2000},[{id:'1',rating:4,body:'Opinión'}]);
  assert.equal(result.source,'specifications');assert.ok(db.calls.every(call=>call.action==='select'));
});
test('huellas de servidor y móvil implementan el mismo algoritmo',()=>{
  const mobile=fs.readFileSync('apps/mobile/src/utils/reviewFingerprint.ts','utf8').split('/**')[1];
  const edge=fs.readFileSync('supabase/functions/_shared/reviewFingerprint.ts','utf8').split('/**')[1];
  assert.equal(mobile,edge);
});
