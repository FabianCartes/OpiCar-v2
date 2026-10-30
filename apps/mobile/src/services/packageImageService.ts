import { vehicleService } from './vehicleService';
import type { GroupedVehicleModel } from '../types/vehicle';
export async function getPackageImages(items: {brand:string;model:string}[]) {
  const distinct=[...new Map(items.map(item=>[item.brand.trim().toUpperCase()+'::'+item.model.trim().toUpperCase(),item])).entries()];
  const images: Record<string,{image_url?:string;image_credit?:string;groupedModel?:GroupedVehicleModel}>={};
  let index=0;
  await Promise.all(Array.from({length:Math.min(4,distinct.length)},async()=>{
    while(index<distinct.length) {
      const [key,item]=distinct[index++];
      const model=await vehicleService.getModelByName(item.brand,item.model);
      if(model) images[key]={image_url:model.representativeVehicle.image_url||undefined,image_credit:model.representativeVehicle.image_credit||undefined,groupedModel:model};
    }
  }));
  return images;
}
