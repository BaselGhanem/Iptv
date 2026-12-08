package com.baselghanem.flix;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

public final class UpdateProvider extends ContentProvider {
  static final String MIME="application/vnd.android.package-archive";
  static final Uri URI=Uri.parse("content://com.baselghanem.flix.update/flix.apk");
  static File apk(android.content.Context c){return new File(c.getCacheDir(),"verified-flix-update.apk");}
  private File checked(Uri u){
    if(!URI.equals(u))throw new IllegalArgumentException("Unknown update");
    return apk(getContext());
  }
  @Override public boolean onCreate(){return true;}
  @Override public String getType(Uri u){checked(u);return MIME;}
  @Override public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
    if(!"r".equals(mode))throw new FileNotFoundException("Read only");
    return ParcelFileDescriptor.open(checked(u),ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u,String[] projection,String selection,String[] args,String sort){
    File f=checked(u);
    String[] names=projection==null?new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE}:projection;
    MatrixCursor c=new MatrixCursor(names);
    Object[] row=new Object[names.length];
    for(int i=0;i<names.length;i++){
      if(OpenableColumns.DISPLAY_NAME.equals(names[i]))row[i]="Basel-Flix.apk";
      if(OpenableColumns.SIZE.equals(names[i]))row[i]=f.length();
    }
    c.addRow(row);return c;
  }
  @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
  @Override public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
  @Override public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
}
