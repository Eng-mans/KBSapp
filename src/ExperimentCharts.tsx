import type {Experiment} from './experiments-model';
import {experimentOverview} from './experiment-overview';
import './experiment-charts.css';
const count=(n:number)=>n.toLocaleString('en-US');
const percent=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:1})+'%';
function slice(start:number,end:number){
 const point=(angle:number)=>[100+83*Math.cos((angle-90)*Math.PI/180),100+83*Math.sin((angle-90)*Math.PI/180)];
 const [x1,y1]=point(start),[x2,y2]=point(end);
 return `M 100 100 L ${x1} ${y1} A 83 83 0 ${end-start>180?1:0} 1 ${x2} ${y2} Z`;
}
export default function ExperimentCharts({rows,showTypes=false}:{rows:Experiment[];showTypes?:boolean}){
 const s=experimentOverview(rows);let angle=0,typeOffset=0;
 const palette=['#176ab2','#279c99','#8c83c4','#dda65c','#cf7e94','#69a6bc','#739d73','#9178a5'];
 const types=s.types.map((type,index)=>({...type,color:palette[index]||`hsl(${(index*137.5)%360} 42% 53%)`}));
 function typeRows(start:number,end?:number){return types.slice(start,end).map(type=><li key={type.label}><i style={{background:type.color}} aria-hidden="true"/><span dir="auto">{type.label}</span><b>{count(type.value)}</b><small dir="ltr">{percent(type.percent)}</small></li>)}
 return <div className={'experimentOverview'+(!showTypes?' experimentOverviewSingle':'')}>
  <section className="experimentOverviewCard" aria-labelledby="experiment-outcomes-title">
   <header><h3 id="experiment-outcomes-title">حالات التجارب</h3><span className="experimentTotal"><b>{count(s.total)}</b> تجربة</span></header>
   <div className="experimentPieBody">
    <svg className="experimentPie" viewBox="0 0 200 200" role="img" aria-label={s.total?s.groups.filter(g=>g.value).map(g=>`${g.label}: ${count(g.value)} (${percent(g.percent)})`).join('، '):'لا توجد تجارب مسجلة'}>
     {!s.total&&<circle cx="100" cy="100" r="83" fill="#e9eff6"/>}
     {s.groups.filter(g=>g.value>0).map(g=>{const start=angle,end=angle+g.percent*3.6;angle=end;const middle=(start+end)/2-90;return <g key={g.id}><title>{`${g.label}: ${count(g.value)} · ${percent(g.percent)}`}</title>{g.percent>=100?<circle cx="100" cy="100" r="83" fill={g.color}/>:<path d={slice(start,end)} fill={g.color} stroke="#fff" strokeWidth="2"/>}{g.percent>=8&&<text x={g.percent>=100?100:100+56*Math.cos(middle*Math.PI/180)} y={g.percent>=100?100:100+56*Math.sin(middle*Math.PI/180)} textAnchor="middle" dominantBaseline="central" fill={g.id==='ongoing'?'#244764':'#fff'}>{percent(g.percent)}</text>}</g>})}
     {!s.total&&<text x="100" y="100" textAnchor="middle" dominantBaseline="central" fill="#7891a8">0</text>}
    </svg>
    <ul className="experimentPieLegend">{s.groups.map(g=><li key={g.id}><i style={{background:g.color}} aria-hidden="true"/><span>{g.label}</span><b>{count(g.value)}</b><small dir="ltr">{percent(g.percent)}</small></li>)}</ul>
   </div>
  </section>
  {showTypes&&<section className="experimentOverviewCard experimentTypes" aria-labelledby="experiment-types-title"><header><h3 id="experiment-types-title">حسب نوع الخامة</h3><span className="experimentTypeCount">{count(types.length)} نوع</span></header>
   <div className="experimentPieBody experimentTypeBody">
    <svg className="experimentPie experimentTypeDonut" viewBox="0 0 200 200" role="img" aria-label={s.total?types.map(t=>`${t.label}: ${count(t.value)} (${percent(t.percent)})`).join('، '):'لا توجد تجارب مسجلة'}>
     <circle cx="100" cy="100" r="76" fill="none" stroke="#edf2f8" strokeWidth="23"/>
     {types.map(type=>{const offset=typeOffset;typeOffset+=type.percent;const gap=types.length>1?Math.min(.85,type.percent*.12):0;return <circle key={type.label} className="experimentTypeSegment" cx="100" cy="100" r="76" fill="none" stroke={type.color} strokeWidth="23" pathLength="100" strokeDasharray={`${type.percent-gap} ${100-type.percent+gap}`} strokeDashoffset={-offset-gap/2} transform="rotate(-90 100 100)"><title>{`${type.label}: ${count(type.value)} · ${percent(type.percent)}`}</title></circle>})}
     <text className="experimentDonutTotal" x="100" y="94" textAnchor="middle" dominantBaseline="central">{count(s.total)}</text><text className="experimentDonutCaption" x="100" y="120" textAnchor="middle">تجربة</text>
    </svg>
    <div className="experimentTypeLegend"><ul className="experimentPieLegend">{typeRows(0,5)}</ul>{types.length>5&&<details className="experimentMoreTypes"><summary>باقي الأنواع ({count(types.length-5)})</summary><ul className="experimentPieLegend">{typeRows(5)}</ul></details>}{!s.total&&<p className="experimentChartEmpty">لا توجد تجارب مسجلة.</p>}</div>
   </div>
  </section>}

 </div>;
}
