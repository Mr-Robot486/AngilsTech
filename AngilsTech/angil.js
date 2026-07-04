/*================================
Changing images
==================================*/
const slides = document.querySelectorAll('.hero-image-circle .slide');
let current = 0;

setInterval(() => {
  slides[current].classList.remove('active');
  current = (current + 1) % slides.length;
  slides[current].classList.add('active');
}, 4000);

document.addEventListener('DOMContentLoaded', ()=>{
//Mobile BTN
const hamburger = document.getElementById('hamburger');
const mobileNav = document.getElementById('mobileNav');
hamburger.addEventListener('click', () => {
  hamburger.classList.toggle('open');
  mobileNav.classList.toggle('open');
});
// Close mobile nav on link click
mobileNav.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    hamburger.classList.remove('open');
    mobileNav.classList.remove('open');
  });
});
})

let currentStep = 1;
let user = false;

// STEPS CONFIG
const steps = {
  1: { fields: ['firstname','lastname','phone','age'] },
  2: { fields: ['email','country','inst','crs', 'skill','level'] },
  3: { fields: ['password','confirm',] }
};

// PROGRESS
function updateProgress(){
  const pct = Math.round(((currentStep-1)/3)*100);
  document.getElementById('progressFill').style.width = (currentStep===4?100:pct)+'%';
  document.getElementById('pctLabel').textContent = (currentStep===4?100:pct)+'% Complete';
  ['1','2','3'].forEach(n=>{
    const pill = document.getElementById('step'+n+'pill');
    pill.className='step-pill';
    if(parseInt(n)<currentStep) pill.classList.add('done');
    else if(parseInt(n)===currentStep) pill.classList.add('active');
  });
  // Update button text
  const btnNext = document.getElementById('btnNext');
  if(currentStep===3) btnNext.textContent='Create Account';
  else btnNext.textContent='Next →';
  // Back button
  document.getElementById('btnBack').style.opacity = currentStep===1?'0.3':'1';
  document.getElementById('btnBack').style.pointerEvents = currentStep===1?'none':'auto';
}

// TOAST
function showToast(msg,type='success'){
  const t=document.getElementById('toast');
  t.textContent=msg;t.className='toast '+type+' show';
  setTimeout(()=>t.classList.remove('show'),3200);
}

// LIVE VALIDATE
function liveValidate(id){
  const val = document.getElementById(id)?.value?.trim();
  const wrap = document.getElementById('fw_'+id);
  const err = document.getElementById('err_'+id);
  let ok = false;
  if(id==='email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  else if(id==='phone') ok = /^\+?[\d\s\-]{8,}$/.test(val);
  else if(id==='confirm') ok = val===document.getElementById('password').value && val.length>0;
  else ok = val && val.length>0;
  wrap.classList.toggle('valid', ok);
  wrap.classList.toggle('invalid', !ok && val?.length>0);
  if(err) err.classList.remove('show');
}

// PASSWORD STRENGTH
function checkStrength(){
  const pw = document.getElementById('password').value;
  const segs = [document.getElementById('seg1'),document.getElementById('seg2'),
                document.getElementById('seg3'),document.getElementById('seg4')];
  const lbl = document.getElementById('strengthLabel');
  segs.forEach(s=>s.style.background='rgba(255,255,255,0.06)');
  let score=0;
  if(pw.length>=8) score++;
  if(/[A-Z]/.test(pw)) score++;
  if(/[0-9]/.test(pw)) score++;
  if(/[^A-Za-z0-9]/.test(pw)) score++;
  const colors=['#f55a72','#f5c842','#00b4e0','#4ade80'];
  const labels=['Weak','Fair','Good','Strong'];
  for(let i=0;i<score;i++) segs[i].style.background=colors[score-1];
  lbl.textContent = pw.length===0?'Enter a password':labels[score-1];
  lbl.style.color = pw.length===0?'var(--muted)':colors[score-1];
  liveValidate('confirm');
  document.getElementById('fw_password').classList.toggle('valid', pw.length>=8);
  document.getElementById('err_password').classList.remove('show');
}

// TOGGLE PW VISIBILITY
function togglePw(inputId){
  const inp = document.getElementById(inputId);
  inp.type = inp.type==='password'?'text':'password';
}

// VALIDATE STEP
function validateStep(step){
  let valid = true;
  const fields = steps[step].fields.filter(f=>f!=='terms');
  fields.forEach(id=>{
    const el = document.getElementById(id);
    const val = el?.value?.trim();
    const wrap = document.getElementById('fw_'+id);
    const err = document.getElementById('err_'+id);
    let ok = false;
    if(id==='email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
    else if(id==='phone') ok = /^\+?[\d\s\-]{8,}$/.test(val);
    else if(id==='confirm') ok = val===document.getElementById('password').value && val.length>=8;
    else if(id==='password') ok = val.length>=8;
    else ok = val && val.length>0;
    wrap.classList.toggle('valid',ok);
    wrap.classList.toggle('invalid',!ok);
    if(!ok){err.classList.add('show');valid=false;}
    else{err.classList.remove('show');}
  });
  return valid;
}

// NEXT
function handleNext(){

// validate current step first
if(!validateStep(currentStep)){
  showToast('Please complete all required fields','error');
  return;
}

// if not last step → go next
if(currentStep < 3){

  document.getElementById('sec'+currentStep).classList.remove('active');

  currentStep++;

  document.getElementById('sec'+currentStep).classList.add('active');

  updateProgress();

  return;
}

// STEP 3 → SAVE USER
const user = {
  firstName: document.getElementById('firstname').value.trim(),
  lastName: document.getElementById('lastname').value.trim(),
  phone: document.getElementById('phone').value.trim(),
  age: document.getElementById('age').value.trim(),

  email: document.getElementById('email').value.trim(),
  country: document.getElementById('country').value,
  institution: document.getElementById('inst').value.trim(),
  course: document.getElementById('crs').value.trim(),
  skill: document.getElementById('skill').value.trim(),
  level: document.getElementById('level').value.trim(),

  password: document.getElementById('password').value,

  createdAt: new Date().toISOString()
};

let users = JSON.parse(localStorage.getItem('ps_users') || '[]');

// prevent duplicate email
if(users.find(u => u.email === user.email)){
  showToast('Email already registered','error');
  return;
}

// save user
users.push(user);
localStorage.setItem('ps_users', JSON.stringify(users));

// login user
localStorage.setItem('ps_current_user', JSON.stringify(user));

showToast('Account created successfully!','success');

// redirect
if (users && currentStep === 3){
setTimeout(()=>{
  openPayment();
},1200);
}
}

// BACK
function handleBack(e){
  e.preventDefault();
  if(currentStep<=1) return;
  document.getElementById('sec'+currentStep).classList.remove('active');
  currentStep--;
  document.getElementById('sec'+currentStep).classList.add('active');
  updateProgress();
}

// RESET
function handleReset(){
  document.querySelectorAll('.form-section input,.form-section select').forEach(el=>{el.value='';});
  document.querySelectorAll('.iw').forEach(w=>{w.classList.remove('valid','invalid');});
  document.querySelectorAll('.ferr').forEach(e=>e.classList.remove('show'));
  termsAccepted=false;
  document.getElementById('strengthLabel').textContent='Enter a password';
  document.querySelectorAll('.strength-seg').forEach(s=>s.style.background='rgba(255,255,255,0.06)');
  showToast('Form has been reset','info');
}

// SUBSCRIBE
function handleSubscribe(){
  const em=document.getElementById('subEmail');
  if(!em.value||!em.value.includes('@')){showToast('Enter a valid email','error');return;}
  em.value='';showToast('✅ Subscribed!','success');
}

// INIT
updateProgress();

//========PAYMENT INTERGRATION==========
var _payOrder = { name:'', price:0, };

// OPEN 
function openPayment(order) {


  _payOrder = order || { name:'Your Order', price:0 };
  var fmt = 'Ksh ' + Number(_payOrder.price).toLocaleString();

  if (order === NaN || order === undefined || order === 0 || order === null){
    document.getElementById('orderAmountChoose').textContent = 'Ksh' +' '+ 1000;
    document.getElementById('mpesaTotal').textContent = 'Ksh' +' '+ 1000;
    document.getElementById('paypalTotal').textContent = 'Ksh' +' '+ 1000;
    document.getElementById('bankTotal').textContent = 'Ksh' +''+ 1000;
    document.getElementById('bankAmountDisplay').textContent = 'Ksh' +' '+ 1000;
  
  } else{

    document.getElementById('orderAmountChoose').textContent = fmt;
    document.getElementById('mpesaTotal').textContent = fmt;
    document.getElementById('paypalTotal').textContent = fmt;
    document.getElementById('bankTotal').textContent = fmt;
    document.getElementById('bankAmountDisplay').textContent = fmt;
  }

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
    function(){ _showSuccess('M-Pesa payment confirmed from '+phone+'. Your order is on its way!','MPE-'+_rand()); }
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
    function(){ _showSuccess('Card payment approved for '+name+'. Order confirmed!','TXN-'+_rand()); }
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
    function(){ _showSuccess('Transfer registered for '+name+' via '+bank+'. We\'ll confirm when funds arrive (1–3 days). Ref: '+ref,ref); }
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
function _showSuccess(msg, ref) {
  document.getElementById('successMsg').textContent = msg;
  document.getElementById('successRef').textContent = 'REF: ' + ref;
  showPayScreen('screenSuccess');
  /* Clear marketplace cart if integrated */
  if(typeof cart !== 'undefined'){ cart=[]; }
  if(typeof saveCart === 'function') saveCart();
  if(typeof updateCartUI === 'function') updateCartUI();
  if(typeof renderCartPanel === 'function') renderCartPanel();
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

/*=================================
    Registration & Application
================================== */
//function openRegistration(){
/*  if (user){
    open('angilReg.html');
    } else{
    //updateUser
    //redirect to dashboard
    }
  }  */

