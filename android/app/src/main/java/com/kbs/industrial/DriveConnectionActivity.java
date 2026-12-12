package com.kbs.industrial;

import android.app.*;
import android.os.*;
import android.content.*;
import android.graphics.Color;
import android.view.*;
import android.widget.*;
import com.google.android.gms.auth.api.identity.*;
import com.google.android.gms.common.api.Scope;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

/** Native Google authorization and Drive round-trip. No WebView or hosted server. */
public class DriveConnectionActivity extends Activity {
 private static final int AUTHORIZE=810;
 private TextView status;private Button start;private boolean busy;
 @Override public void onCreate(Bundle state){super.onCreate(state);
  LinearLayout page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(28,24,28,24);page.setBackgroundColor(Color.rgb(244,247,252));
  if(Build.VERSION.SDK_INT>=35)page.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets b=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(28+b.left,24+b.top,28+b.right,24+b.bottom);return i;});
  TextView title=new TextView(this);title.setText("KBS — اختبار اتصال Google Drive المباشر");title.setTextSize(22);page.addView(title);
  TextView note=new TextView(this);note.setText("نسخة اختبار 2.5.3\nالاختبار يفتح Google من التطبيق، ثم ينشئ مجلدًا تجريبيًا جديدًا ويرفع ملفًا صغيرًا ويقرأه ويتحقق منه، وبعدها ينقل ملف ومجلد الاختبار إلى المهملات.\nالاختبار لا ينقل بيانات KBS الحالية. اكتمال استقلال جميع وظائف البرنامج مرحلة تالية.");note.setTextSize(17);note.setPadding(0,20,0,20);page.addView(note);
  start=new Button(this);start.setText("ربط Google Drive وبدء الاختبار");start.setOnClickListener(v->authorize());page.addView(start);
  Button back=new Button(this);back.setText("رجوع إلى KBS");back.setOnClickListener(v->finish());page.addView(back);
  ScrollView scroll=new ScrollView(this);status=new TextView(this);status.setTextSize(17);status.setTextIsSelectable(true);scroll.addView(status);page.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));setContentView(page);
 }
 private void log(String line){runOnUiThread(()->{if(!isFinishing())status.append(line+"\n\n");});}
 private void end(){runOnUiThread(()->{busy=false;start.setEnabled(true);});}
 private void fail(Exception e){String code=e instanceof com.google.android.gms.common.api.ApiException?" (Google: "+((com.google.android.gms.common.api.ApiException)e).getStatusCode()+")":"";log("لم يكتمل الاختبار"+code+": "+(e.getMessage()==null?e.getClass().getSimpleName():e.getMessage()));end();}
 private void authorize(){if(busy)return;busy=true;start.setEnabled(false);status.setText("");log("1. طلب إذن Google Drive مباشرة من Google Play services…");
  AuthorizationRequest request=AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/drive.file"))).build();
  Identity.getAuthorizationClient(this).authorize(request).addOnSuccessListener(result->{
   try{if(result.hasResolution()){if(result.getPendingIntent()==null)throw new IOException("تعذر فتح موافقة Google.");startIntentSenderForResult(result.getPendingIntent().getIntentSender(),AUTHORIZE,null,0,0,0);}else accepted(result);}catch(Exception e){fail(e);}
  }).addOnFailureListener(this::fail);
 }
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request!=AUTHORIZE)return;if(result!=RESULT_OK||data==null){log("تم إلغاء موافقة Google. لم يبدأ رفع ملف الاختبار.");end();return;}try{accepted(Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data));}catch(Exception e){fail(e);}}
 private void accepted(AuthorizationResult result)throws Exception{String token=result.getAccessToken();if(token==null||token.isEmpty())throw new IOException("Google لم يرجع إذن الوصول.");log("2. تمت موافقة Google. جارٍ اختبار Drive…");new Thread(()->roundTrip(token),"KBS-Drive-direct-test").start();}
 private void roundTrip(String token){String folder=null,file=null;boolean success=false;try{
  JSONObject about=new JSONObject(new String(call(token,"GET","https://www.googleapis.com/drive/v3/about?fields=user(emailAddress),storageQuota",null,null),StandardCharsets.UTF_8));
  log("الحساب: "+about.getJSONObject("user").optString("emailAddress","غير متاح"));
  String marker=UUID.randomUUID().toString();
  folder=new JSONObject(new String(call(token,"POST","https://www.googleapis.com/drive/v3/files?fields=id",new JSONObject().put("name","KBS direct connection test - "+marker).put("mimeType","application/vnd.google-apps.folder").put("appProperties",new JSONObject().put("kbsConnectionTest",marker)).toString().getBytes(StandardCharsets.UTF_8),"application/json; charset=UTF-8"),StandardCharsets.UTF_8)).getString("id");
  log("3. تم إنشاء مجلد اختبار جديد.");
  byte[] expected=("KBS direct Drive test\n"+marker+"\nاختبار اتصال مستقل\n").getBytes(StandardCharsets.UTF_8);String boundary="kbs_"+marker.replace("-","");
  JSONObject metadata=new JSONObject().put("name","KBS-connection-check.txt").put("parents",new JSONArray().put(folder)).put("appProperties",new JSONObject().put("kbsConnectionTest",marker));
  ByteArrayOutputStream multipart=new ByteArrayOutputStream();multipart.write(("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+metadata+"\r\n--"+boundary+"\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n").getBytes(StandardCharsets.UTF_8));multipart.write(expected);multipart.write(("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8));
  file=new JSONObject(new String(call(token,"POST","https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",multipart.toByteArray(),"multipart/related; boundary="+boundary),StandardCharsets.UTF_8)).getString("id");log("4. تم رفع ملف الاختبار.");
  byte[] actual=call(token,"GET","https://www.googleapis.com/drive/v3/files/"+file+"?alt=media",null,null);
  if(!MessageDigest.isEqual(MessageDigest.getInstance("SHA-256").digest(expected),MessageDigest.getInstance("SHA-256").digest(actual)))throw new IOException("الملف المقروء لا يطابق الملف المرفوع.");
  log("5. تم تنزيل الملف والتحقق من مطابقته بـ SHA-256.");success=true;
 }catch(Exception e){log("لم يكتمل اختبار Drive: "+(e.getMessage()==null?e.getClass().getSimpleName():e.getMessage()));}finally{
  boolean clean=true;
  if(file!=null)try{trash(token,file);}catch(Exception e){clean=false;log("تعذر تنظيف ملف الاختبار. يمكنك حذفه من مجلد الاختبار في Drive.");}
  if(folder!=null)try{trash(token,folder);}catch(Exception e){clean=false;log("تعذر تنظيف مجلد الاختبار. يمكنك نقله إلى المهملات من Drive.");}
  if(success){if(clean)log("6. تم نقل ملف ومجلد الاختبار إلى المهملات.");log("نجح اختبار الاتصال المباشر بـ Google Drive.\nأرسل صورة النتيجة للمتابعة بنقل مسارات المرفقات وQCP. هذه النتيجة لا تعني أن كل وظائف KBS أصبحت مستقلة بالفعل.");}end();
 }}
 private void trash(String token,String id)throws Exception{if(!id.matches("[A-Za-z0-9_-]+"))throw new IOException("معرف غير صالح.");call(token,"PATCH","https://www.googleapis.com/drive/v3/files/"+id+"?fields=id", "{\"trashed\":true}".getBytes(StandardCharsets.UTF_8),"application/json");}
 private byte[] call(String token,String method,String address,byte[] body,String contentType)throws Exception{
  URL url=new URL(address);if(!"https".equals(url.getProtocol())||!"www.googleapis.com".equals(url.getHost())||!(url.getPath().startsWith("/drive/v3/")||url.getPath().startsWith("/upload/drive/v3/")))throw new IOException("وجهة اتصال غير مسموحة.");
  HttpURLConnection c=(HttpURLConnection)url.openConnection();try{c.setInstanceFollowRedirects(false);c.setConnectTimeout(20000);c.setReadTimeout(30000);c.setRequestMethod(method);c.setRequestProperty("Authorization","Bearer "+token);if(body!=null){c.setDoOutput(true);c.setRequestProperty("Content-Type",contentType);c.setFixedLengthStreamingMode(body.length);try(OutputStream out=c.getOutputStream()){out.write(body);}}
   int status=c.getResponseCode();InputStream stream=status>=200&&status<300?c.getInputStream():c.getErrorStream();ByteArrayOutputStream out=new ByteArrayOutputStream();if(stream!=null)try(InputStream in=stream){byte[] buffer=new byte[8192];int count;while((count=in.read(buffer))!=-1){if(out.size()+count>1048576)throw new IOException("استجابة اختبار أكبر من الحد المسموح.");out.write(buffer,0,count);}}
   if(status<200||status>=300){String message="Google Drive HTTP "+status;try{JSONObject error=new JSONObject(out.toString("UTF-8")).getJSONObject("error");message+=" — "+error.optString("message","");}catch(Exception ignored){}throw new IOException(message);}return out.toByteArray();
  }finally{c.disconnect();}
 }
}
