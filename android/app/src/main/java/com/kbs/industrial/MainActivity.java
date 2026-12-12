package com.kbs.industrial;

import android.app.*;
import android.os.*;
import android.net.Uri;
import android.content.*;
import android.graphics.Color;
import android.webkit.*;
import android.view.*;
import android.widget.*;
import androidx.webkit.*;
import org.json.*;
import java.io.*;
import java.util.*;

/** Offline APK assets with native file selection/export; Firebase is the data backend. */
public class MainActivity extends Activity {
 private static final String ORIGIN="https://appassets.androidplatform.net";
 private volatile boolean deviceUnlocked=false;private boolean webStarted=false,unlocking=false;private long pausedAt=-1;private TextView lockText;
 private WebView web; private ValueCallback<Uri[]> chooser;
 private SecureStore secureStore;private final java.util.concurrent.ExecutorService storageExecutor=java.util.concurrent.Executors.newSingleThreadExecutor();
 private android.net.ConnectivityManager connectivity;private android.net.ConnectivityManager.NetworkCallback networkCallback;
 private OfflineLease lease; private LinearLayout leaseLock; private final Handler leaseTimer=new Handler(Looper.getMainLooper());
 private final java.util.concurrent.ExecutorService verifier=java.util.concurrent.Executors.newSingleThreadExecutor();
 private final Runnable leaseTick=new Runnable(){public void run(){updateLeaseLock();leaseTimer.postDelayed(this,1000);}};
 private javax.crypto.SecretKey exportKey;private File exportFile; private OutputStream exportStream; private String exportName,exportMime; private long exportSize;
 private static final int PICK=701,SAVE=702,GOOGLE_LOGIN=703,DRIVE_LINK=704;
 private androidx.webkit.JavaScriptReplyProxy googleReply,driveReply;private int googleId,driveId;private String driveToken,driveAccount;
 private static final String WEB_CLIENT="516856837289-5eap41vmpvfcm3oipu0dp0qtfr1t7439.apps.googleusercontent.com";
 @Override public void onCreate(Bundle state){super.onCreate(state);
  // Screenshots are enabled at the owner's request. Local storage remains encrypted.
  lease=new OfflineLease(this);secureStore=new SecureStore(this);
  getWindow().setStatusBarColor(Color.rgb(12,77,162));getWindow().setNavigationBarColor(Color.rgb(12,77,162));
  web=new WebView(this);web.setBackgroundColor(Color.rgb(244,247,252));FrameLayout root=new FrameLayout(this);root.setBackgroundColor(Color.rgb(12,77,162));root.addView(web,new FrameLayout.LayoutParams(-1,-1));setContentView(root);
  leaseLock=new LinearLayout(this);leaseLock.setOrientation(LinearLayout.VERTICAL);leaseLock.setGravity(Gravity.CENTER);leaseLock.setPadding(32,32,32,32);leaseLock.setBackgroundColor(Color.rgb(244,247,252));
  lockText=new TextView(this);lockText.setText("KBS\nيلزم التحقق بالإنترنت لفتح مساحة العمل.\nمهلة الأوفلاين 48 ساعة من آخر تحقق ناجح.\nتعديلاتك المعلقة محفوظة.");lockText.setGravity(Gravity.CENTER);lockText.setTextSize(20);leaseLock.addView(lockText);
  Button device=new Button(this);device.setText("فتح بقفل الجهاز");device.setOnClickListener(v->askDeviceUnlock());leaseLock.addView(device);
  Button reconnect=new Button(this);reconnect.setText("اتصال وإعادة التحقق");reconnect.setOnClickListener(v->web.evaluateJavascript("window.dispatchEvent(new Event('kbs-lease-recheck'))",null));leaseLock.addView(reconnect);
  Button account=new Button(this);account.setText("تسجيل الخروج");account.setOnClickListener(v->web.evaluateJavascript("window.dispatchEvent(new Event('kbs-lease-signout'))",null));leaseLock.addView(account);root.addView(leaseLock,new FrameLayout.LayoutParams(-1,-1));leaseLock.setVisibility(View.GONE);
  if(Build.VERSION.SDK_INT>=35){root.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});}
  WebSettings settings=web.getSettings();settings.setUseWideViewPort(true);settings.setLoadWithOverviewMode(false);settings.setTextZoom(100);settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setSupportMultipleWindows(false);settings.setJavaScriptCanOpenWindowsAutomatically(false);settings.setMediaPlaybackRequiresUserGesture(true);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/",path->{
   if(path.isEmpty())path="index.html";if(path.contains(".."))return missing();
   try{String mime=path.endsWith(".js")||path.endsWith(".mjs")?"text/javascript":path.endsWith(".css")?"text/css":path.endsWith(".html")?"text/html":path.endsWith(".json")?"application/json":path.endsWith(".svg")?"image/svg+xml":mime(path);
    Map<String,String> headers=new HashMap<>();headers.put("Cache-Control","no-cache");headers.put("Content-Security-Policy","frame-src 'none'; object-src 'none'; base-uri 'self'");
    return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,getAssets().open("www/"+path));
   }catch(IOException e){return missing();}
  }).build();
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){if("appassets.androidplatform.net".equals(r.getUrl().getHost()))return loader.shouldInterceptRequest(r.getUrl());return null;}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){if(ORIGIN.equals(origin(r.getUrl())))return false;if(r.isForMainFrame())external(r.getUrl());return true;}
   @Override public void onReceivedSslError(WebView v,SslErrorHandler handler,android.net.http.SslError error){handler.cancel();}
  });
  if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){new AlertDialog.Builder(this).setMessage("حدّث Android System WebView أو Chrome لتشغيل KBS.").setPositiveButton("إغلاق",(d,w)->finish()).setCancelable(false).show();return;}
  WebViewCompat.addWebMessageListener(web,"KBSNative",Collections.singleton(ORIGIN),(view,message,sourceOrigin,mainFrame,reply)->{
   if(!mainFrame||!ORIGIN.equals(origin(sourceOrigin)))return;
   try{
    if(!deviceUnlocked)throw new IOException("device-locked");JSONObject m=new JSONObject(message.getData());int id=m.getInt("id");String op=m.optString("op");
    if(op.equals("google-login")){
     if(googleReply!=null)throw new IOException("busy");googleReply=reply;googleId=id;
     com.google.android.gms.auth.api.identity.GetSignInIntentRequest request=com.google.android.gms.auth.api.identity.GetSignInIntentRequest.builder().setServerClientId(WEB_CLIENT).setNonce(UUID.randomUUID().toString()).build();
     com.google.android.gms.auth.api.identity.Identity.getSignInClient(this).getSignInIntent(request).addOnSuccessListener(pending->{try{startIntentSenderForResult(pending.getIntentSender(),GOOGLE_LOGIN,null,0,0,0);}catch(Exception e){googleError();}}).addOnFailureListener(e->googleError());return;
    }
    if(op.equals("drive-connect")){
     if(!nativeAllowed()||driveReply!=null)throw new IOException("lease-required");driveReply=reply;driveId=id;
     com.google.android.gms.auth.api.identity.AuthorizationRequest request=com.google.android.gms.auth.api.identity.AuthorizationRequest.builder().setRequestedScopes(Arrays.asList(new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/drive.file"),new com.google.android.gms.common.api.Scope("https://www.googleapis.com/auth/userinfo.email"))).build();
     com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).authorize(request).addOnSuccessListener(result->{try{if(result.hasResolution()){startIntentSenderForResult(result.getPendingIntent().getIntentSender(),DRIVE_LINK,null,0,0,0);}else acceptDrive(result.getAccessToken());}catch(Exception e){driveError();}}).addOnFailureListener(e->driveError());return;
    }
    if(op.equals("drive-request")){
     if(!nativeAllowed())throw new IOException("lease-required");if(driveToken==null||!lease.status(lease.boundUid()).optString("email").equalsIgnoreCase(driveAccount)){reply.postMessage(new JSONObject().put("id",id).put("error","اربط حساب Drive المطابق من إعدادات التطبيق أولًا.").toString());return;}String token=driveToken,uid=lease.boundUid();
     verifier.execute(()->{try{JSONObject value=DirectDrive.request(token,m);runOnUiThread(()->{try{if(!nativeAllowed()||!uid.equals(lease.boundUid()))throw new IOException();reply.postMessage(new JSONObject().put("id",id).put("value",value).toString());}catch(Exception ignored){}});}catch(Exception e){runOnUiThread(()->{try{reply.postMessage(new JSONObject().put("id",id).put("error","تعذر طلب Drive؛ تحقق من الربط وصلاحية الملف.").toString());}catch(Exception ignored){}});}});return;
    }
    if(op.startsWith("store-")){
     boolean authStore=m.optString("namespace").equals("auth");String scope=authStore?"auth":"work:"+lease.boundUid();
     if(!authStore&&(!nativeAllowed()||!m.optString("actor").equals(lease.boundUid())))throw new IOException("lease-required");
     storageExecutor.execute(()->{try{
      if(!authStore&&(!nativeAllowed()||!scope.equals("work:"+lease.boundUid())))throw new IOException("lease-required");
      JSONObject value=secureStore.handle(m,scope);runOnUiThread(()->{try{reply.postMessage(new JSONObject().put("id",id).put("value",value).toString());}catch(Exception ignored){}});
     }catch(Exception e){runOnUiThread(()->{try{reply.postMessage(new JSONObject().put("id",id).put("error","تعذر فتح أو حفظ التخزين المشفر. لم تُحذف بياناتك.").toString());}catch(Exception ignored){}});}});return;
    }
    if(op.equals("lease-status")){String uid=m.optString("uid");lease.bind(uid);reply.postMessage(new JSONObject().put("id",id).put("value",lease.status(uid)).toString());updateLeaseLock();return;}
    if(op.equals("lease-verify")){
     String uid=m.getString("uid"),token=m.getString("token");lease.bind(uid);long generation=lease.generation();
     verifier.execute(()->{JSONObject result;try{result=lease.accept(FirebaseLeaseVerifier.verify(token,uid),uid,generation);}
      catch(FirebaseLeaseVerifier.Refused denied){try{lease.requireSignIn(uid,"revoked");result=OfflineLease.signInDenied("revoked");}catch(Exception ignored){result=null;}}
      catch(Exception unavailable){try{result=lease.status(uid);}catch(Exception ignored){result=null;}}
      final JSONObject value=result;runOnUiThread(()->{try{reply.postMessage(new JSONObject().put("id",id).put("value",value==null?OfflineLease.denied("unavailable"):value).toString());}catch(Exception ignored){}updateLeaseLock();});
     });return;
    }
    if(op.equals("lease-lock")){lease.requireSignIn(m.getString("uid"),"revoked");reply.postMessage(new JSONObject().put("id",id).put("ok",true).toString());updateLeaseLock();return;}
    if(op.equals("lease-logout")){driveToken=null;driveAccount=null;if(secureStore.hasAuthSession())throw new IOException("auth-signout-incomplete");lease.signedOut();reply.postMessage(new JSONObject().put("id",id).put("ok",true).toString());updateLeaseLock();return;}
    if(!nativeAllowed())throw new IOException("يلزم تجديد تصريح KBS بالإنترنت.");
    handle(m);reply.postMessage(new JSONObject().put("id",id).put("ok",true).toString());
   }catch(Exception e){try{reply.postMessage(new JSONObject().put("id",new JSONObject(message.getData()).optInt("id")).put("error","تعذر تنفيذ الطلب الآمن.").toString());}catch(Exception ignored){}}
  });
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){if(!nativeAllowed()){cb.onReceiveValue(null);updateLeaseLock();return true;}if(chooser!=null)chooser.onReceiveValue(null);chooser=cb;Intent i=params.createIntent();i.addCategory(Intent.CATEGORY_OPENABLE);try{startActivityForResult(i,PICK);}catch(Exception e){chooser=null;cb.onReceiveValue(null);toast("تعذر فتح اختيار الملفات");}return true;}
   @Override public boolean onJsAlert(WebView v,String u,String message,JsResult r){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("حسنًا",(d,w)->r.confirm()).setOnCancelListener(d->r.cancel()).show();return true;}
   @Override public boolean onJsConfirm(WebView v,String u,String message,JsResult r){new AlertDialog.Builder(MainActivity.this).setMessage(message).setPositiveButton("تأكيد",(d,w)->r.confirm()).setNegativeButton("إلغاء",(d,w)->r.cancel()).setOnCancelListener(d->r.cancel()).show();return true;}
  });
  web.setDownloadListener((url,ua,disposition,mime,length)->{if(!nativeAllowed()){updateLeaseLock();return;}if(url.startsWith("https://"))external(Uri.parse(url));else toast("استخدم زر التصدير داخل KBS.");});
  watchConnectivity();askDeviceUnlock();leaseTimer.post(leaseTick);
 }
 private void watchConnectivity(){
  try{connectivity=(android.net.ConnectivityManager)getSystemService(CONNECTIVITY_SERVICE);if(connectivity==null)return;
   networkCallback=new android.net.ConnectivityManager.NetworkCallback(){
    private final Set<android.net.Network> validated=Collections.synchronizedSet(new HashSet<>());
    @Override public void onCapabilitiesChanged(android.net.Network network,android.net.NetworkCapabilities caps){
     if(caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)&&caps.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED)){
      if(validated.add(network))runOnUiThread(()->{if(web!=null&&webStarted)web.evaluateJavascript("window.dispatchEvent(new Event('kbs-network-restored'))",null);});
     }else validated.remove(network);
    }
    @Override public void onLost(android.net.Network network){validated.remove(network);}
   };
   if(Build.VERSION.SDK_INT>=24)connectivity.registerDefaultNetworkCallback(networkCallback);
   else connectivity.registerNetworkCallback(new android.net.NetworkRequest.Builder().addCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET).build(),networkCallback);
  }catch(Exception ignored){networkCallback=null;}
 }
 private void askDeviceUnlock(){
  if(unlocking||isFinishing())return;android.app.KeyguardManager km=(android.app.KeyguardManager)getSystemService(KEYGUARD_SERVICE);
  if(km==null||!km.isDeviceSecure()){new AlertDialog.Builder(this).setMessage("حماية بيانات KBS تحتاج قفل شاشة للجهاز. فعّل PIN أو كلمة مرور للجهاز ثم افتح التطبيق.").setPositiveButton("إعدادات الأمان",(d,w)->startActivity(new Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS))).setNegativeButton("إغلاق",(d,w)->finish()).show();updateLeaseLock();return;}
  Intent confirm=km.createConfirmDeviceCredentialIntent("فتح KBS","أكد هويتك بقفل الجهاز");if(confirm==null){updateLeaseLock();return;}unlocking=true;startActivityForResult(confirm,705);
 }
 private void googleError(){try{if(googleReply!=null)googleReply.postMessage(new JSONObject().put("id",googleId).put("error","تعذر دخول Google. راجع إعداد OAuth للحزمة والشهادة.").toString());}catch(Exception ignored){}googleReply=null;}
 private void driveError(){try{if(driveReply!=null)driveReply.postMessage(new JSONObject().put("id",driveId).put("error","تعذر ربط Drive. يلزم عميل OAuth لأندرويد مطابق لاسم الحزمة وبصمة شهادة التوقيع، وحساب Google المطابق لحساب KBS.").toString());}catch(Exception ignored){}driveReply=null;}
 private void acceptDrive(String token){String uid=lease.boundUid();verifier.execute(()->{try{
  String email=DirectDrive.email(token);if(!nativeAllowed()||!uid.equals(lease.boundUid())||!email.equalsIgnoreCase(lease.status(uid).optString("email")))throw new IOException();
  runOnUiThread(()->{try{driveToken=token;driveAccount=email;if(driveReply!=null)driveReply.postMessage(new JSONObject().put("id",driveId).put("value",new JSONObject().put("connected",true).put("email",email)).toString());driveReply=null;}catch(Exception ignored){driveError();}});
 }catch(Exception e){runOnUiThread(()->driveError());}});}
 private boolean nativeAllowed(){try{return deviceUnlocked&&lease.status(lease.boundUid()).optBoolean("allowed");}catch(Exception e){return false;}}
 private void updateLeaseLock(){if(web==null||leaseLock==null)return;boolean locked=!deviceUnlocked||!lease.boundUid().isEmpty()&&!nativeAllowed();if(!deviceUnlocked)lockText.setText("KBS\nافتح التطبيق بقفل الجهاز لحماية البيانات المحلية.");else lockText.setText("KBS\nيلزم التحقق بالإنترنت لفتح مساحة العمل.\nمهلة الأوفلاين 48 ساعة من آخر تحقق ناجح.\nالتعديلات المعلقة محفوظة.");web.setVisibility(locked?View.INVISIBLE:View.VISIBLE);leaseLock.setVisibility(locked?View.VISIBLE:View.GONE);}
 private static String origin(Uri u){return u.getScheme()+"://"+u.getAuthority();}
 private static String mime(String path){String m=java.net.URLConnection.guessContentTypeFromName(path);return m==null?"application/octet-stream":m;}
 private static WebResourceResponse missing(){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
 private void external(Uri uri){if(!lease.boundUid().isEmpty()&&!nativeAllowed()){updateLeaseLock();return;}if(!"https".equals(uri.getScheme())&&!"http".equals(uri.getScheme()))return;try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception e){toast("لا يوجد تطبيق لفتح الرابط");}}
 private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
 private void cleanup(){try{if(exportStream!=null)exportStream.close();}catch(Exception ignored){}exportStream=null;exportKey=null;if(exportFile!=null)exportFile.delete();exportFile=null;exportSize=0;}
 private void handle(JSONObject m)throws Exception{
  String op=m.getString("op");if(op.equals("drive-test")){startActivity(new Intent(this,DriveConnectionActivity.class));return;}if(op.equals("external")){external(Uri.parse(m.getString("url")));return;}
  if(op.equals("begin")){if(exportFile!=null)throw new IOException("يوجد تصدير آخر قيد الحفظ");exportName=m.optString("name","KBS-export").replaceAll("[\\\\/\\p{Cntrl}]","_");exportMime=m.optString("mime","application/octet-stream");if(exportName.length()>180)exportName=exportName.substring(0,180);exportFile=File.createTempFile("kbs-export-",".tmp",getCacheDir());javax.crypto.KeyGenerator generator=javax.crypto.KeyGenerator.getInstance("AES");generator.init(256);exportKey=generator.generateKey();javax.crypto.Cipher cipher=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");cipher.init(javax.crypto.Cipher.ENCRYPT_MODE,exportKey);FileOutputStream raw=new FileOutputStream(exportFile);raw.write(cipher.getIV());exportStream=new javax.crypto.CipherOutputStream(raw,cipher);exportSize=0;return;}
  if(op.equals("chunk")){if(exportStream==null)throw new IOException("التصدير غير جاهز");String part=m.getString("data");if(part.length()>400000)throw new IOException("جزء الملف كبير");byte[] bytes=android.util.Base64.decode(part,android.util.Base64.DEFAULT);exportSize+=bytes.length;if(exportSize>180L*1024*1024){cleanup();throw new IOException("الملف أكبر من 180 MB");}exportStream.write(bytes);return;}
  if(op.equals("end")){if(exportStream==null)throw new IOException("التصدير غير جاهز");exportStream.close();exportStream=null;Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(exportMime.isEmpty()?"application/octet-stream":exportMime).putExtra(Intent.EXTRA_TITLE,exportName);startActivityForResult(save,SAVE);return;}
  if(op.equals("cancel")){cleanup();return;}throw new IOException("طلب غير معروف");
 }
 @Override protected void onActivityResult(int request,int result,Intent intent){super.onActivityResult(request,result,intent);if(request==705){unlocking=false;if(result==RESULT_OK){deviceUnlocked=true;pausedAt=-1;if(!webStarted){webStarted=true;web.loadUrl(ORIGIN+"/index.html?app=android&native=3");}else web.evaluateJavascript("window.dispatchEvent(new Event('focus'))",null);}updateLeaseLock();return;}if(pausedAt>=0&&SystemClock.elapsedRealtime()-pausedAt>300000){deviceUnlocked=false;updateLeaseLock();}if(request==GOOGLE_LOGIN){try{if(result!=RESULT_OK)throw new IOException();com.google.android.gms.auth.api.identity.SignInCredential account=com.google.android.gms.auth.api.identity.Identity.getSignInClient(this).getSignInCredentialFromIntent(intent);String token=account.getGoogleIdToken();if(token==null)throw new IOException();googleReply.postMessage(new JSONObject().put("id",googleId).put("value",new JSONObject().put("idToken",token)).toString());}catch(Exception e){try{googleReply.postMessage(new JSONObject().put("id",googleId).put("error","تعذر دخول Google الأصلي. راجع عميل Android OAuth للحزمة والشهادة، أو استخدم حساب البريد وكلمة المرور.").toString());}catch(Exception ignored){}}finally{googleReply=null;}return;}
  if(request==DRIVE_LINK){if(result!=RESULT_OK||intent==null){driveError();return;}try{acceptDrive(com.google.android.gms.auth.api.identity.Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(intent).getAccessToken());}catch(Exception e){driveError();}return;}
  if(request==PICK){if(chooser!=null){chooser.onReceiveValue(nativeAllowed()?WebChromeClient.FileChooserParams.parseResult(result,intent):null);chooser=null;}return;}
  if(request==SAVE){if(!nativeAllowed()){cleanup();updateLeaseLock();return;}if(result!=RESULT_OK||intent==null||intent.getData()==null){cleanup();toast("تم إلغاء حفظ الملف");return;}Uri uri=intent.getData();File pending=exportFile;new Thread(()->{try{try(InputStream verify=exportInput(pending)){byte[] check=new byte[65536];while(verify.read(check)!=-1){}}}catch(Exception e){runOnUiThread(()->{cleanup();toast("تعذر التحقق من ملف التصدير.");});return;}try(InputStream in=exportInput(pending);OutputStream out=getContentResolver().openOutputStream(uri,"w")){if(out==null)throw new IOException();byte[] buf=new byte[65536];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);runOnUiThread(()->toast("تم حفظ الملف"));}catch(Exception e){runOnUiThread(()->toast("تعذر حفظ الملف. أعد التصدير."));}finally{runOnUiThread(()->cleanup());}},"KBS-export").start();}}
 private InputStream exportInput(File file)throws Exception{FileInputStream raw=new FileInputStream(file);try{byte[] iv=new byte[12];new java.io.DataInputStream(raw).readFully(iv);javax.crypto.Cipher c=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");c.init(javax.crypto.Cipher.DECRYPT_MODE,exportKey,new javax.crypto.spec.GCMParameterSpec(128,iv));return new javax.crypto.CipherInputStream(raw,c);}catch(Exception e){raw.close();throw e;}}
 @Override public void onBackPressed(){web.evaluateJavascript("window.KBSNativeBack ? window.KBSNativeBack() : false",r->{if("true".equals(r))return;if(web.canGoBack())web.goBack();else new AlertDialog.Builder(this).setMessage("إغلاق KBS؟ التعديلات المعلقة محفوظة على الجهاز.").setPositiveButton("إغلاق",(d,w)->finish()).setNegativeButton("رجوع",null).show();});}
 @Override protected void onResume(){super.onResume();if(web!=null){if(pausedAt>=0&&SystemClock.elapsedRealtime()-pausedAt>300000)deviceUnlocked=false;if(!deviceUnlocked&&!unlocking)askDeviceUnlock();updateLeaseLock();web.onResume();web.evaluateJavascript("window.dispatchEvent(new Event('focus'))",null);}}
 @Override protected void onPause(){pausedAt=SystemClock.elapsedRealtime();if(web!=null){web.setVisibility(View.INVISIBLE);web.onPause();CookieManager.getInstance().flush();}super.onPause();}
 @Override protected void onDestroy(){leaseTimer.removeCallbacksAndMessages(null);if(connectivity!=null&&networkCallback!=null)try{connectivity.unregisterNetworkCallback(networkCallback);}catch(Exception ignored){}verifier.shutdownNow();storageExecutor.shutdownNow();secureStore.close();if(chooser!=null)chooser.onReceiveValue(null);cleanup();if(web!=null)web.destroy();super.onDestroy();}
}
