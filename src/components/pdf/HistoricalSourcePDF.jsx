import React from 'react';
import { Document, Page, View, Text, StyleSheet, Font, Image } from '@react-pdf/renderer';
import Regular from '../../assets/fonts/Montserrat/Montserrat-Regular.ttf';
import Bold from '../../assets/fonts/Montserrat/Montserrat-Bold.ttf';
import Logo from '../../assets/images/otelexi/logo-light.png';
Font.register({family:'HistoricalSourceRegular',src:Regular});
Font.register({family:'HistoricalSourceBold',src:Bold});
const S=StyleSheet.create({page:{padding:30,paddingBottom:48,fontFamily:'HistoricalSourceRegular',fontSize:9,color:'#243447'},title:{fontFamily:'HistoricalSourceBold',fontSize:17,color:'#1746bd',marginBottom:5},logo:{width:100,height:35,objectFit:'contain',marginBottom:8},note:{backgroundColor:'#f0f3f8',padding:8,marginVertical:8},row:{flexDirection:'row',borderBottomWidth:0.5,borderBottomColor:'#d8dbe0',paddingVertical:5},head:{backgroundColor:'#1746bd',color:'#ffffff',fontFamily:'HistoricalSourceBold'},desc:{width:'46%',paddingHorizontal:3},qty:{width:'10%',textAlign:'right',paddingHorizontal:3},num:{width:'22%',textAlign:'right',paddingHorizontal:3},summary:{marginTop:12,alignSelf:'flex-end',width:'65%'},line:{flexDirection:'row',justifyContent:'space-between',paddingVertical:3},footer:{position:'absolute',bottom:20,left:30,right:30,textAlign:'center',color:'#526174',fontSize:8}});
export const sourceValue = v => v===null || v===undefined || v==='' ? 'Not established' : String(v);
export const sourceMoney = (v,c='NGN') => v===null || v===undefined || v==='' ? 'Not established' : `${c} ${Number(v).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export const canRenderHistorical = (type,doc) => ['invoice','quotation','proforma'].includes(type) && !!doc?.historical_details?.details?.header && Array.isArray(doc.historical_details.details.items);
export default function HistoricalSourcePDF({kind,doc}) {
  if(!canRenderHistorical(kind,doc)) throw new Error('Historical source metadata unavailable');
  const meta=doc.historical_details,d=meta.details,h=d.header,c=doc.currency||'NGN';
  const kindLabel={invoice:'Sales invoice',quotation:'Quotation',proforma:'Proforma invoice'}[kind];
  return <Document title={`Historical ${kindLabel} - ${meta.recon_id}`}><Page size="A4" style={S.page}>
    <Image src={Logo} style={S.logo}/><Text style={S.title}>{kindLabel} — Historical record</Text>
    <Text>Internal reconciliation copy — not an original or newly issued document</Text>
    <Text>Original reference: {sourceValue(doc.external_document_number)}</Text>
    <Text>Internal reference: {sourceValue(doc[kind+'_number'])} · {meta.recon_id} · Revision {meta.revision}</Text>
    <Text>Client: {sourceValue(doc.client?.company_name||doc.client_name)}</Text>
    <Text>Issue date: {sourceValue(doc.issue_date)} · {kind==='invoice'?'Due':'Expiry'} date: {sourceValue(h.due_or_expiry_date)}</Text>
    <View style={S.note}><Text>{d.provisional?'Original invoice details pending; temporary line represents face value only.':'Reconstructed from historical source data. Printed values are retained independently.'}</Text>{d.source_exception&&<Text>Source note: {d.source_exception}</Text>}{!d.line_tax_complete&&<Text>Line VAT incomplete — unknown values are not zero or exempt.</Text>}{kind==='invoice'&&<Text>Payment evidence: {sourceValue(d.payment_state)}</Text>}</View>
    <View style={[S.row,S.head]}><Text style={S.desc}>Source item / VAT</Text><Text style={S.qty}>Qty</Text><Text style={S.num}>Unit price</Text><Text style={S.num}>Printed total</Text></View>
    {d.items.map((item,i)=><View key={`${item.id||'line'}-${i}`} style={S.row} wrap={false}><View style={S.desc}><Text>{sourceValue(item.description)}</Text>{item.sku&&<Text>SKU: {item.sku}</Text>}{item.size&&<Text>Size: {item.size}</Text>}<Text>VAT rate: {item.tax_rate==null?'Not established':`${item.tax_rate}%`} · VAT: {sourceMoney(item.tax_amount,c)}</Text></View><Text style={S.qty}>{sourceValue(item.quantity)}</Text><Text style={S.num}>{sourceMoney(item.unit_price,c)}</Text><Text style={S.num}>{sourceMoney(item.line_total,c)}</Text></View>)}
    <View style={S.summary} wrap={false}>{[['Subtotal','subtotal'],['Discount','discount_amount'],['Taxable amount','taxable_amount'],['VAT','tax_amount'],['Face value','total_amount']].map(([label,key])=><View key={key} style={S.line}><Text>{label}</Text><Text>{sourceMoney(h[key],c)}</Text></View>)}</View>
    <Text fixed style={S.footer} render={({pageNumber,totalPages})=>`Historical reconciliation copy · ${meta.recon_id} · ${pageNumber}/${totalPages}`}/>
  </Page></Document>;
}
