// Both print and browser drills use one canonical set of paths and evidence.
// Test expectations never enter the photo reader or the walk solver.
import {unpack} from './field.js';

const edge=(to,meters,stairs=false)=>({to,meters,stairs});
export function fieldPlans(){
 const plan={goal:'G',nodes:[
  {id:'A',label:'West entry',edges:{right:edge('B',12)}},
  {id:'B',label:'Decision desk',edges:{back:edge('C',6),straight:edge('G',8,true),right:edge('G',24)}},
  {id:'C',label:'Return corner',edges:{left:edge('A',10)}},
  {id:'G',label:'Studio',edges:{}},
 ],starts:[
  {id:'A-walk',node:'A',label:'West entry · Standard',stepFree:false},
  {id:'A-step-free',node:'A',label:'West entry · Step-free',stepFree:true},
  {id:'B-walk',node:'B',label:'Desk entry · Standard',stepFree:false},
  {id:'B-step-free',node:'B',label:'Desk entry · Step-free',stepFree:true},
 ]};
 const create=b=>unpack(JSON.stringify({version:1,title:'Studio tabletop',target:'Studio',plan,readings:{A:['right'],B:b,C:['left']}}));
 return [
  {file:'01-first-reading.json',survey:create(['back','right']),expectedPassed:0},
  {file:'02-stairs.json',survey:create(['straight']),expectedPassed:2},
  {file:'03-confirmed-direction.json',survey:create(['right']),expectedPassed:4},
 ];
}
export const CARDS=[
 {id:'A',number:'',arrow:'right',file:'A.png'},
 {id:'B',number:'01',arrow:'back',file:'B-01.png'},
 {id:'C',number:'',arrow:'left',file:'C.png'},
 {id:'B',number:'02',arrow:'straight',file:'B-02.png'},
 {id:'B',number:'03',arrow:'right',file:'B-03.png'},
];
