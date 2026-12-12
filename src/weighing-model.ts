export function scaleReading(rows:{id:string;kilograms:number}[]|null,selected:string[]){
 if(!rows)return null;const ids=new Set(selected);let reading=0;
 for(const row of rows)if(ids.has(row.id)){if(!Number.isFinite(row.kilograms)||row.kilograms<0)return null;reading+=row.kilograms;}
 return Number.isFinite(reading)?Math.round(reading*1e6)/1e6:null;
}
