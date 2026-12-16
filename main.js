const {app,BrowserWindow,Menu}=require('electron')
app.whenReady().then(()=>{
  Menu.setApplicationMenu(null)
  const win=new BrowserWindow({width:1260,height:840,minWidth:900,minHeight:640,backgroundColor:'#0d1120',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  win.loadFile('index.html')
})
app.on('window-all-closed',()=>app.quit())
