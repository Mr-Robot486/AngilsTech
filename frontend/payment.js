 //  PAYMENT 

 var _payOrder = { name:'', price:0, };

 // OPEN
 // order: { id, name, price } — e.g. a course from AT.COURSES, or any
 // object with a display name and a numeric price. Falls back to a
 // generic Ksh 1000 placeholder only if no usable price was given.
 function openPayment(order) {

   _payOrder = order || { name:'Reg fee', price:0 };

   var priceNum = Number(_payOrder.price);
   var validPrice = !isNaN(priceNum) && priceNum > 0;
   var amount = validPrice ? priceNum : 1000;
   var fmt = 'Ksh ' + amount.toLocaleString();

   document.getElementById('orderItemName').textContent = _payOrder.name || 'Reg fee';
   document.getElementById('orderAmountChoose').textContent = fmt;
   document.getElementById('mpesaTotal').textContent = fmt;
   document.getElementById('paypalTotal').textContent = fmt;
   document.getElementById('bankTotal').textContent = fmt;
   document.getElementById('bankAmountDisplay').textContent = fmt;

   var ref = 'PSS-' + Math.floor(100000 + Math.random() * 900000);
   document.getElementById('bankRef').textContent = ref;
   document.getElementById('bankRefInline').textContent = ref;
   document.getElementById('bankRefCopyBtn').onclick = function(){ copyPayText(ref,'Reference'); };
 
   showPayScreen('screenChoose');
   document.getElementById('payOverlay').classList.add('active');
   document.body.style.overflow = 'hidden';
 }
 
 function closePayment() {
   document.getElementById('payOverlay').classList.remove('active');
   document.body.style.overflow = '';
   if (isLoggedIn && name === 'reg fee' )
    window.location.href = 'dashboard.html';
   
   setTimeout(function(){
     _clearPayForms();
     showPayScreen('screenChoose');
   }, 300);
 }
 
 function showPayScreen(id) {
   document.querySelectorAll('.pay-screen').forEach(function(s){ s.classList.remove('show'); });
   document.getElementById(id).classList.add('show');
   document.getElementById('payModal').scrollTop = 0;
 }
 
 //  LIVE PHONE DISPLAY
 function updatePhoneDisplay() {
   var v = document.getElementById('mpesaPhone').value.trim() || 'your phone';
   document.getElementById('mpesaPhoneDisplay').textContent = v;
 }
 
 // FORMAT HELPERS 
 function formatCard(el) {
   var v = el.value.replace(/\D/g,'').slice(0,16);
   el.value = v.replace(/(.{4})/g,'$1 ').trim();
 }
 function formatExpiry(el) {
   var v = el.value.replace(/\D/g,'').slice(0,4);
   if(v.length >= 2) v = v.slice(0,2) + ' / ' + v.slice(2);
   el.value = v;
 }
 
 // ERROR HELPERS 
 function _showErr(id){ var e=document.getElementById(id); if(e) e.classList.add('show'); }
 function _hideErr(id){ var e=document.getElementById(id); if(e) e.classList.remove('show'); }
 function _errField(inpId, errId, on){
   var el=document.getElementById(inpId);
   if(el) el.classList.toggle('err',on);
   on ? _showErr(errId) : _hideErr(errId);
 }
 
 // M-PESA 
 function processMpesa() {
   var phone = document.getElementById('mpesaPhone').value.trim().replace(/\s/g,'');
   _hideErr('mpesaPhoneErr');
   document.getElementById('mpesaPhone').classList.remove('err');
   if(!phone || !/^(\+?254|0)[17]\d{8}$/.test(phone)){
     _errField('mpesaPhone','mpesaPhoneErr',true); return;
   }
   _runProcessing(
     'Sending STK Push…',
     'Check your phone for the M-Pesa prompt',
     ['Sending push to '+phone,'Waiting for PIN entry','Verifying with Safaricom'],
     function(){ _showSuccess('M-Pesa payment confirmed from '+phone+'. Your order is on its way!','MPE-'+_rand(),'M-Pesa'); }
   );
 }
 
 // PAYPAL / CARD 
 function processPaypal() {
   var ok=true;
   var name=document.getElementById('cardName').value.trim();
   var num=document.getElementById('cardNumber').value.replace(/\s/g,'');
   var exp=document.getElementById('cardExpiry').value.replace(/\s/g,'');
   var cvv=document.getElementById('cardCvv').value.trim();
   ['cardNameErr','cardNumberErr','cardExpiryErr','cardCvvErr'].forEach(_hideErr);
   ['cardName','cardNumber','cardExpiry','cardCvv'].forEach(function(i){ document.getElementById(i).classList.remove('err'); });
   if(!name){_errField('cardName','cardNameErr',true);ok=false;}
   if(num.length<16||!/^\d+$/.test(num)){_errField('cardNumber','cardNumberErr',true);ok=false;}
   if(!/^\d{2}\/\d{2}$/.test(exp)){_errField('cardExpiry','cardExpiryErr',true);ok=false;}
   if(cvv.length<3){_errField('cardCvv','cardCvvErr',true);ok=false;}
   if(!ok) return;
   _runProcessing(
     'Processing Card Payment…',
     'Encrypting and authorizing your card',
     ['Encrypting card data','Authorizing with bank','Confirming transaction'],
     function(){ _showSuccess('Card payment approved for '+name+'. Order confirmed!','TXN-'+_rand(),'Card/PayPal'); }
   );
 }
 
 // BANK TRANSFER 
 function processBank() {
   var ok=true;
   var name=document.getElementById('bankSenderName').value.trim();
   var bank=document.getElementById('bankSenderBank').value.trim();
   ['bankNameErr','bankBankErr'].forEach(_hideErr);
   ['bankSenderName','bankSenderBank'].forEach(function(i){ document.getElementById(i).classList.remove('err'); });
   if(!name){_errField('bankSenderName','bankNameErr',true);ok=false;}
   if(!bank){_errField('bankSenderBank','bankBankErr',true);ok=false;}
   if(!ok) return;
   var ref=document.getElementById('bankRef').textContent;
   _runProcessing(
     'Registering Transfer…',
     'Recording your transfer details',
     ['Saving transfer info','Generating confirmation','Notifying finance team'],
     function(){ _showSuccess('Transfer registered for '+name+' via '+bank+'. We\'ll confirm when funds arrive (1–3 days). Ref: '+ref,ref,'Bank Transfer'); }
   );
 }
 
 // PROCESSING ANIMATION 
 function _runProcessing(title, subtitle, steps, onDone) {
   showPayScreen('screenProcessing');
   document.getElementById('processingTitle').textContent = title;
   document.getElementById('processingSubtitle').textContent = subtitle;
   var dots=['pd1','pd2','pd3'], txts=['ps1','ps2','ps3'];
   dots.forEach(function(d,i){
     var el=document.getElementById(d); el.className='proc-dot';
     document.getElementById(txts[i]).textContent = steps[i]||'Processing…';
   });
   var step=0;
   function advance(){
     if(step>0) document.getElementById(dots[step-1]).className='proc-dot done';
     if(step<dots.length){
       document.getElementById(dots[step]).classList.add('active');
       step++; setTimeout(advance, 1100+Math.random()*500);
     } else {
       document.getElementById(dots[dots.length-1]).className='proc-dot done';
       setTimeout(onDone, 500);
     }
   }
   setTimeout(advance, 700);
 }
 
 // SUCCESS 
 function _showSuccess(msg, ref, method) {
   document.getElementById('successMsg').textContent = msg;
   document.getElementById('successRef').textContent = 'REF: ' + ref;
   showPayScreen('screenSuccess');
   /* Clear marketplace cart if integrated */
   if(typeof cart !== 'undefined'){ cart=[]; }
   if(typeof saveCart === 'function') saveCart();
   if(typeof updateCartUI === 'function') updateCartUI();
   if(typeof renderCartPanel === 'function') renderCartPanel();

   /* Let the page that opened this payment react to success — e.g.
      record a course enrollment. Define window.onPaymentSuccess
      before calling openPayment() to hook into this. */
   if (typeof window.onPaymentSuccess === 'function') {
     window.onPaymentSuccess(_payOrder, ref, method || '');
   }
 }
 
 // COPY 
 function copyPayText(text, label) {
   navigator.clipboard.writeText(text).then(function(){
     _payToast(label+' copied!','success');
   }).catch(function(){
     _payToast('Copy failed — please copy manually','error');
   });
 }
 
 // TOAST 
 function _payToast(msg, type) {
   var t=document.getElementById('payToast');
   t.textContent=msg; t.className='pay-toast '+(type||'info')+' show';
   setTimeout(function(){ t.classList.remove('show'); }, 2800);
 }
 
 // UTILS 
 function _rand(){ return Math.floor(100000+Math.random()*900000); }
 function _clearPayForms(){
   ['mpesaPhone','cardName','cardNumber','cardExpiry','cardCvv','bankSenderName','bankSenderBank']
     .forEach(function(id){ var el=document.getElementById(id); if(el) el.value=''; });
   document.querySelectorAll('.pay-input').forEach(function(i){ i.classList.remove('err'); });
   document.querySelectorAll('.field-err').forEach(function(e){ e.classList.remove('show'); });
 }
 
 // CLOSE ON OVERLAY / ESC 
 document.getElementById('payOverlay').addEventListener('click', function(e){
   if(e.target===this) closePayment();
 });
 document.addEventListener('keydown', function(e){
   if(e.key==='Escape') closePayment();
 });
 
 // AUTO-OPEN LOGIC: Runs when any page loads
 window.addEventListener('DOMContentLoaded', () => {
   const user = JSON.parse(localStorage.getItem('ps_current_user'));
   const pendingAction = localStorage.getItem('post_login_action');
 
   if (user && pendingAction) {
       // Clear the memory so it doesn't pop up every time you refresh
       localStorage.removeItem('post_login_action');
 
       // Execute the action that was interrupted by the login
       if (pendingAction === 'open_elec') {
           openElectricityCard();
       } else if (pendingAction === 'open_cart') {
           if(typeof openCart === "function") openCart(e);
       }
   }
 });