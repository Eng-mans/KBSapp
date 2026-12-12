export type Rect=[number,number,number,number];
export type Piece={source:number;crop:Rect;target:Rect};
// Original approved artwork is reflowed, not redrawn: continuation rows and signatures stay present.
export const injectionPieces:Piece[]=[
 {source:0,crop:[0,0,612,247],target:[0,0,612,247]},
 {source:0,crop:[79.4,253.5,533,753.8],target:[79.4,247,533,672]},
 {source:1,crop:[79.4,107.6,533,145.7],target:[79.4,672,533,704.4]},
 {source:1,crop:[0,636,612,710],target:[0,706,612,766]}
];
export const injectionNotes:Rect=[140,710,560,733];
export const mixingNotes:Rect=[140,706,574,742];
export function mapRect(rect:Rect,piece:Piece):Rect{const [x,y,x2,y2]=rect,[cx,cy,cx2,cy2]=piece.crop,[tx,ty,tx2,ty2]=piece.target,sx=(tx2-tx)/(cx2-cx),sy=(ty2-ty)/(cy2-cy);return[tx+(x-cx)*sx,ty+(y-cy)*sy,tx+(x2-cx)*sx,ty+(y2-cy)*sy]}
export function injectionRect(source:number,rect:Rect):Rect{const cy=(rect[1]+rect[3])/2,piece=injectionPieces.find(p=>p.source===source&&cy>=p.crop[1]&&cy<=p.crop[3]);if(!piece)throw Error('خانة غير موجودة في تخطيط نموذج الحقن.');return mapRect(rect,piece)}
