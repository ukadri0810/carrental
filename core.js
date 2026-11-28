(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RentalCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const money=n=>Math.round(Number(n)*100);
const fields=['base','batta','toll','discount','gst'];
const total=b=>money(b.base)+money(b.batta)+money(b.toll)-money(b.discount)+money(b.gst);
const paid=b=>(b.payments||[]).filter(p=>!p.voidedAt).reduce((a,p)=>a+p.amount,0);
const balance=b=>total(b)-paid(b);
const payStatus=b=>total(b)===0?'No amount due':balance(b)<0?'Overpaid':balance(b)===0?'Paid':paid(b)>0?'Partially paid':'Unpaid';
const vehicleKey=s=>String(s||'').replace(/[^a-z0-9]/gi,'').toUpperCase();
const journey=b=>['One Way','Return'].includes(b.journeyType)?b.journeyType:'Unspecified';
const journeyLabel=b=>journey(b)==='Unspecified'?'Not specified':journey(b)+' Rental';
const endLabel=b=>journey(b)==='One Way'?'Drop':journey(b)==='Return'?'Return':'Trip end';
const returnLocation=b=>journey(b)==='Return'?(b.returnLocation||b.pickup):'';
// One-way bookings without an end reserve the vehicle from pickup through local midnight.
function reservationEnd(b){const start=Date.parse(b.start),end=Date.parse(b.end);if(Number.isFinite(end)&&end>start)return end;if(journey(b)!=='One Way'||!Number.isFinite(start))return NaN;const d=new Date(start);d.setHours(24,0,0,0);return d.getTime();}
function validate(b,all=[]){
 if(journey(b)==='Unspecified')throw Error('Select One Way or Return rental.');
 for(const f of ['customer','car','reg','pickup','drop','start'])if(!String(b[f]||'').trim())throw Error('Required: '+f);
 const start=Date.parse(b.start);if(!Number.isFinite(start))throw Error('Enter a valid pickup date and time.');
 if(journey(b)==='Return'&&(!Number.isFinite(Date.parse(b.end))||Date.parse(b.end)<=start))throw Error('Return date and time must be after pickup.');
 const end=reservationEnd(b);
 for(const f of fields)if(!Number.isFinite(Number(b[f]))||Number(b[f])<0||!Number.isSafeInteger(money(b[f])))throw Error('Invalid amount: '+f);
 if(money(b.discount)>money(b.base)+money(b.batta)+money(b.toll))throw Error('Discount cannot exceed the pre-tax fare.');
 if(!Number.isSafeInteger(total(b)))throw Error('Total amount is too large.');
 if(b.status!=='Cancelled'&&all.some(x=>x.id!==b.id&&x.status!=='Cancelled'&&vehicleKey(x.reg)===vehicleKey(b.reg)&&Date.parse(x.start)<end&&reservationEnd(x)>start))throw Error('This vehicle already has an overlapping booking.');
 if(total(b)<paid(b))throw Error('Revised fare is below recorded payments. Reverse the relevant payment first or handle the refund outside this trial.');
 return b;
}
// Trip status is independent of the financial ledger. Only forward transitions are allowed.
const nextStatuses=b=>({Confirmed:['Ongoing','Cancelled'],Ongoing:['Completed','Cancelled'],Completed:[],Cancelled:[]}[b.status]||[]).slice();
function changeStatus(b,next,at=new Date().toISOString()){
 if(!nextStatuses(b).includes(next))throw Error('This booking status change is not allowed.');
 if(!Number.isFinite(Date.parse(at)))throw Error('Invalid status change time.');
 const updated={...b,status:next,updatedAt:at,statusHistory:[...(b.statusHistory||[]),{from:b.status,to:next,at}]};
 if(next==='Ongoing')updated.startedAt=at;
 if(next==='Completed')updated.completedAt=at;
 if(next==='Cancelled')updated.cancelledAt=at;
 return updated;
}
function addPayment(b,amount,mode,date,reference,id){const p=money(amount);if(b.status==='Cancelled')throw Error('Cannot record a payment for a cancelled booking.');if(!Number.isSafeInteger(p)||p<=0||p>balance(b))throw Error('Enter a positive amount no greater than the outstanding balance.');if(!mode||!date||!Number.isFinite(Date.parse(date)))throw Error('Payment method and date are required.');return {...b,payments:[...(b.payments||[]),{id,amount:p,mode,date,reference,createdAt:new Date().toISOString()}]};}
function voidPayment(b,id,reason){if(!reason.trim())throw Error('A reversal reason is required.');if(!(b.payments||[]).some(p=>p.id===id&&!p.voidedAt))throw Error('Payment not found or already reversed.');return {...b,payments:b.payments.map(p=>p.id===id?{...p,voidedAt:new Date().toISOString(),voidReason:reason}:p)};}
return {money,total,paid,balance,payStatus,journey,journeyLabel,endLabel,returnLocation,reservationEnd,validate,nextStatuses,changeStatus,addPayment,voidPayment};});
