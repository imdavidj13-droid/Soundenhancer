set "CL=/MP4"
for /f "usebackq tokens=*" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do set "VSROOT=%%i"
call "%VSROOT%\Common7\Tools\VsDevCmd.bat" -arch=x64
if errorlevel 1 exit /b 1
set "ROOT=%CD%\upstream\fxsound"
if not exist engine-lib\audiopassthru.lib for %%p in (dsp\DfxDsp audiopassthru\audiopassthru) do (
  msbuild "%ROOT%\%%p.vcxproj" /m /v:minimal /clp:ErrorsOnly /p:Configuration=Release /p:Platform=x64 /p:PlatformToolset=v145 /p:WindowsTargetPlatformVersion=10.0 /p:OutDir=%CD%\engine-lib\ /p:TreatWarningAsError=false /p:MultiProcessorCompilation=true || exit /b 1
)
dir engine-lib
cl /nologo /std:c++17 /MT /EHsc /O2 /I"%ROOT%\dsp\include" /I"%ROOT%\audiopassthru\include" native\fxhost.cpp engine-lib\DfxDsp.lib engine-lib\audiopassthru.lib ole32.lib oleaut32.lib uuid.lib advapi32.lib shell32.lib user32.lib winmm.lib ksuser.lib shlwapi.lib avrt.lib propsys.lib version.lib comctl32.lib setupapi.lib ws2_32.lib wininet.lib wintrust.lib crypt32.lib powrprof.lib strmiids.lib dxguid.lib iphlpapi.lib netapi32.lib gdi32.lib /Fe:SonaEngine.exe || exit /b 1
cl /nologo /std:c++17 /MT /EHsc /O2 native\device.cpp ole32.lib /Fe:SonaDevice.exe || exit /b 1
