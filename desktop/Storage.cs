using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

// Windows ships WinSQLite3. All access is limited to this table in the user's local profile.
internal sealed class Archives : IDisposable
{
    const string Library = "winsqlite3.dll";
    const int ROW = 100, DONE = 101;
    IntPtr db = IntPtr.Zero;
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int sqlite3_open16(string filename,out IntPtr database);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_close(IntPtr database);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern IntPtr sqlite3_errmsg16(IntPtr database);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int sqlite3_prepare16_v2(IntPtr database,string sql,int size,out IntPtr statement, IntPtr tail);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern int sqlite3_bind_text16(IntPtr statement,int index,string value,int size,IntPtr destructor);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_step(IntPtr statement);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern IntPtr sqlite3_column_text16(IntPtr statement,int index);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_finalize(IntPtr statement);
    [DllImport(Library, CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_busy_timeout(IntPtr database,int ms);

    internal Archives(string file)
    {
        if(sqlite3_open16(file,out db)!=0)throw new Exception("无法打开本地存档库。");
        Check(sqlite3_busy_timeout(db,4000));
        Query("PRAGMA journal_mode = WAL");
        Query("PRAGMA synchronous = FULL");
        Query("CREATE TABLE IF NOT EXISTS archive (k TEXT PRIMARY KEY, payload TEXT NOT NULL) WITHOUT ROWID");
    }
    void Check(int code)
    {
        if(code!=0)throw new Exception("存档写入失败 (" + code + ") "+Marshal.PtrToStringUni(sqlite3_errmsg16(db)));
    }
    string Query(string sql,params string[] args)
    {
        IntPtr stmt;
        Check(sqlite3_prepare16_v2(db,sql,-1,out stmt,IntPtr.Zero));
        try
        {
            for(int j=0;j<args.Length;j++)
                Check(sqlite3_bind_text16(stmt,j+1,args[j],-1,new IntPtr(-1)));
            int result=sqlite3_step(stmt);
            if(result==ROW)return Marshal.PtrToStringUni(sqlite3_column_text16(stmt,0));
            if(result!=DONE)Check(result);
            return null;
        }
        finally{sqlite3_finalize(stmt);}
    }
    string Read(string key){return Query("SELECT payload FROM archive WHERE k=?",key);}
    void Write(string key,string data)
    {
        Query("INSERT OR REPLACE INTO archive(k,payload) VALUES(?,?)",key,data);
    }
    static string Part(string key)
    {
        if(key==null||!Regex.IsMatch(key,@"\Ar[1-9][0-9]*/(log|t[0-9]+)\z"))throw new Exception("无效的存档片段。");
        return key;
    }
    internal string[] Execute(MessageData message)
    {
        if(message.op=="heads")
        {
            var list=new string[10];
            for(int n=0;n<10;n++)list[n]=Read((n+1)+"/head");
            return list;
        }
        if(message.slot<1||message.slot>10) throw new Exception("无效的存档序号。");
        string prefix=message.slot+"/";
        if(message.op=="read")
            return Array.ConvertAll(message.keys,key=>Read(prefix+Part(key)));
        if(message.op!="commit")throw new Exception("不支持的存档操作。");
        Query("BEGIN IMMEDIATE");
        try
        {
            string prior=Read(prefix+"revision")??"";
            if(prior!=message.expected)throw new Exception("conflict");
            if(message.purge!=null)
            {
                if(message.purge!=""&&!Regex.IsMatch(message.purge,@"\Ar[1-9][0-9]*/\z"))
                    throw new Exception("无效的存档范围。");
                Query("DELETE FROM archive WHERE k GLOB ?",prefix+message.purge+"*");
            }
            if(message.head!=null)
            {
                if(!Regex.IsMatch(message.revision??"",@"\A[a-f0-9]{32}\z"))throw new Exception("存档标识无效。");
                foreach(var p in message.writes)Write(prefix+Part(p.Key),p.Value);
                Write(prefix+"head",message.head);
                Write(prefix+"revision",message.revision);
            }
            Query("COMMIT");
            return null;
        }
        catch{Query("ROLLBACK");throw;}
    }
    public void Dispose()
    {
        if(db!=IntPtr.Zero){sqlite3_close(db);db=IntPtr.Zero;}
    }
}
public sealed class MessageData
{
    public int id {get;set;}
    public string name {get;set;}
    public string data {get;set;}
    public string op {get;set;}
    public int slot {get;set;}
    public string[] keys {get;set;}
    public string head {get;set;}
    public string purge {get;set;}
    public string expected {get;set;}
    public string revision {get;set;}
    public Dictionary<string,string> writes {get;set;}
    public bool ok {get;set;}
}
