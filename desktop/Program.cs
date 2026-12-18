using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Drawing;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("AI Tank Arena")]
[assembly: AssemblyProduct("AI 坦克乱斗")]
[assembly: AssemblyCopyright("Copyright (c) 2026 Fcp888")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

internal static class Program
{
    internal static readonly string Root=Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA")??
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AI-Tank-Arena");
    internal static byte[] Resource(string name)
    {
        using(var input=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using(var output=new MemoryStream())
        {
            if(input==null)throw new FileNotFoundException(name);
            input.CopyTo(output);return output.ToArray();
        }
    }
    static Assembly Resolve(object sender,ResolveEventArgs ev)
    {
        var name=new AssemblyName(ev.Name).Name;
        if(name!="Microsoft.Web.WebView2.Core"&&name!="Microsoft.Web.WebView2.WinForms")return null;
        return Assembly.Load(Resource(name+".dll"));
    }
    static string PrepareRuntime()
    {
        const string name="WebView2Loader.dll";
        byte[] bytes=Resource(name);
        string root;
        using(var sha=SHA256.Create())
        {
            root=Path.Combine(Root,"runtime",BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").Substring(0,16));
        }
        Directory.CreateDirectory(root);
        var target=Path.Combine(root,name);
        if(!File.Exists(target))File.WriteAllBytes(target,bytes);
        if(!File.ReadAllBytes(target).SequenceEqual(bytes))throw new Exception("WebView2 启动组件校验失败。请关闭程序并移除损坏的组件后再试。\n"+target);
        return root;
    }
    [STAThread]
    static void Main()
    {
        AppDomain.CurrentDomain.AssemblyResolve+=Resolve;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try{Run(PrepareRuntime());}
        catch(Exception e){MessageBox.Show("启动失败\n"+e.Message,"AI 坦克乱斗",MessageBoxButtons.OK,MessageBoxIcon.Error);}
    }
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(string nativePath)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(nativePath);
        using(var form=new MainWindow())Application.Run(form);
    }
}
internal sealed class MainWindow : Form
{
    const string Home="https://arena.invalid/";
    readonly JavaScriptSerializer json=new JavaScriptSerializer {MaxJsonLength=Int32.MaxValue,RecursionLimit=48};
    readonly Archives store;
    readonly WebView2 view=new WebView2();
    readonly Timer closeTimer=new Timer{Interval=12000};
    bool ready,approved,closing;
    FormWindowState previous;
    public MainWindow()
    {
        Text="AI 坦克乱斗";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(13,17,24);
        AutoScaleMode=AutoScaleMode.Dpi;
        MinimumSize=new Size(840,620);
        var work=Screen.PrimaryScreen.WorkingArea;
        using(var gfx=Graphics.FromHwnd(IntPtr.Zero)){
            float scale=gfx.DpiX/96f;
            ClientSize=new Size((int)Math.Min(1480*scale,work.Width*.93),(int)Math.Min(936*scale,work.Height*.90));
        }
        view.DefaultBackgroundColor=BackColor;
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        var folder=Path.Combine(Program.Root,"saves");
        Directory.CreateDirectory(folder);
        store=new Archives(Path.Combine(folder,"arena.sqlite3"));
        Shown+=Init;
        FormClosing+=OnClose;
        closeTimer.Tick+=delegate{
            closeTimer.Stop();
            if(MessageBox.Show(this,"尚未收到保存确认。强制退出可能丢失最后的更改。仍要退出吗？","保存进行中",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)==DialogResult.Yes){
                approved=true;Close();
            }else closing=false;
        };
        FormClosed+=delegate{closeTimer.Dispose();view.Dispose();store.Dispose();};
    }
    async void Init(object sender,EventArgs args)
    {
        try
        {
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Root,"WebView"));
            await view.EnsureCoreWebView2Async(env);
            if(IsDisposed)return;
            var core=view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsZoomControlEnabled=true;
            core.Settings.IsWebMessageEnabled=true;
            core.NavigationStarting+=delegate(object s,CoreWebView2NavigationStartingEventArgs e){if(e.Uri!=Home)e.Cancel=true;};
            core.NewWindowRequested+=delegate(object s,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;};
            core.PermissionRequested+=delegate(object s,CoreWebView2PermissionRequestedEventArgs e){e.State=CoreWebView2PermissionState.Deny;};
            var page=Program.Resource("Arena.html");
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=delegate(object s,CoreWebView2WebResourceRequestedEventArgs e){
                var url=e.Request.Uri;
                if(url==Home)
                    e.Response=env.CreateWebResourceResponse(new MemoryStream(page,false),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; frame-src 'self' about:; worker-src blob:; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'");
                else if(url.StartsWith("https:")||url.StartsWith("http:"))
                    e.Response=env.CreateWebResourceResponse(null,403,"Offline","");
            };
            core.WebMessageReceived+=ProcessMessage;
            core.NavigationCompleted+=delegate(object s,CoreWebView2NavigationCompletedEventArgs e){ready=e.IsSuccess;};
            core.ContainsFullScreenElementChanged+=delegate{
                if(core.ContainsFullScreenElement){
                    previous=WindowState;WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Maximized;
                }else{
                    WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.Sizable;WindowState=previous;
                }
            };
            core.DownloadStarting+=delegate(object s,CoreWebView2DownloadStartingEventArgs e){e.Cancel=true;};
            core.Navigate(Home);
        }
        catch(Exception e)
        {
            approved=true;
            MessageBox.Show(this,"无法启动游戏界面。请检查 Microsoft Edge WebView2 Runtime。\n"+e.Message,Text,MessageBoxButtons.OK,MessageBoxIcon.Error);
            Close();
        }
    }
    void SaveJson(MessageData message)
    {
        // Use the Windows picker outside the WebView callback. The page never provides a target path.
        int id=message.id;
        string response;
        try{
            using(var dialog=new SaveFileDialog()){
                dialog.Title="保存导出文件";
                dialog.Filter="JSON (*.json)|*.json";
                dialog.DefaultExt="json";dialog.OverwritePrompt=true;
                dialog.FileName=Path.GetFileName(message.name);
                bool ok=dialog.ShowDialog(this)==DialogResult.OK;
                if(ok){
                    if(!String.Equals(Path.GetExtension(dialog.FileName),".json",StringComparison.OrdinalIgnoreCase))
                        throw new InvalidOperationException("文件名必须以 .json 结尾。");
                    File.WriteAllText(dialog.FileName,message.data,new UTF8Encoding(false));
                }
                response=json.Serialize(new {id=id,result=ok});
            }
        }catch(Exception err){response=json.Serialize(new {id=id,error=err.Message});}
        if(!IsDisposed)view.CoreWebView2.PostWebMessageAsJson(response);
    }
    void ProcessMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e)
    {
        if(e.Source!=Home)return;
        int id=0;string response;
        try{
            var msg=json.Deserialize<MessageData>(e.WebMessageAsJson);
            id=msg.id;
            if(msg.op=="export"){
                BeginInvoke(new Action(delegate{SaveJson(msg);}));
                return;
            }
            if(msg.op=="closed"){
                if(!closing)return;
                closeTimer.Stop();closing=false;
                if(msg.ok){approved=true;BeginInvoke(new Action(Close));}
                return;
            }
            var result=store.Execute(msg);
            response=json.Serialize(new {id=id,result=result});
        }catch(Exception err){response=json.Serialize(new {id=id,error=err.Message});}
        if(!IsDisposed)view.CoreWebView2.PostWebMessageAsJson(response);
    }
    void OnClose(object sender,FormClosingEventArgs e)
    {
        if(!ready||approved||view.CoreWebView2==null)return;
        e.Cancel=true;
        if(closing)return;
        closing=true;closeTimer.Start();
        try{view.CoreWebView2.PostWebMessageAsJson("{\"close\":true}");}
        catch{closeTimer.Stop();e.Cancel=false;}
    }
}
