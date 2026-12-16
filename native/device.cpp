#define NOMINMAX
#include <windows.h>
#include <setupapi.h>
#include <newdev.h>
#include <urlmon.h>
#include <bcrypt.h>
#include <shellapi.h>
#include <filesystem>
#include <fstream>
#include <vector>
#include <string>
#include <iostream>
#pragma comment(lib,"setupapi.lib")
#pragma comment(lib,"newdev.lib")
#pragma comment(lib,"urlmon.lib")
#pragma comment(lib,"bcrypt.lib")
#pragma comment(lib,"shell32.lib")
namespace fs=std::filesystem;
const wchar_t hw[]=L"ROOT\\FXVAD\0";
const std::wstring base=L"https://raw.githubusercontent.com/fxsound2/fxsound-app/576eb5d38895af236d7cc6e7fc8fd3f79a3be012/Installer/Drivers/Version14/win10/x64/";
struct Package {const wchar_t* name; const char* digest;};
const Package files[]={
 {L"fxvad.inf","B7049BFCE3BD60EDE027518785D3087C48F546E0FF082AF634EB9D819C81D273"},
 {L"fxvad.sys","425629B6309000013E8CD1A9B827BEE365D21C9F743873AADD0C3BC96A999D2A"},
 {L"fxvadntamd64.cat","25C8DAE186155D20F74FEEDEFB4F84161E4215925B8FD0C898F68F3E50EBCD7D"}};
void require(bool ok){if(!ok){DWORD err=GetLastError();throw err?err:DWORD(ERROR_GEN_FAILURE);}}
void fetch(const fs::path& dir,Package f){
 auto file=dir/f.name;
 HRESULT hr=URLDownloadToFileW(nullptr,(base+f.name).c_str(),file.c_str(),0,nullptr);
 if(FAILED(hr))throw DWORD(hr);
 auto size=fs::file_size(file);
 if(!size||size>20000000)throw DWORD(ERROR_INVALID_DATA);
 std::vector<unsigned char> data(size);
 std::ifstream in(file,std::ios::binary);
 if(!in.read((char*)data.data(),size))throw DWORD(ERROR_READ_FAULT);
 BCRYPT_ALG_HANDLE alg=nullptr;
 unsigned char hash[32];
 if(BCryptOpenAlgorithmProvider(&alg,BCRYPT_SHA256_ALGORITHM,nullptr,0)||
    BCryptHash(alg,nullptr,0,data.data(),ULONG(size),hash,32))throw DWORD(ERROR_INVALID_DATA);
 BCryptCloseAlgorithmProvider(alg,0);
 char hex[65]={};
 for(int i=0;i<32;i++)sprintf_s(hex+2*i,3,"%02X",hash[i]);
 if(strcmp(hex,f.digest))throw DWORD(ERROR_CRC);
}
struct Set{
 HDEVINFO h;
 ~Set(){if(h!=INVALID_HANDLE_VALUE)SetupDiDestroyDeviceInfoList(h);}
};
bool exists(){
 Set a{SetupDiGetClassDevsW(nullptr,nullptr,nullptr,DIGCF_ALLCLASSES|DIGCF_PRESENT)};
 require(a.h!=INVALID_HANDLE_VALUE);
 SP_DEVINFO_DATA d{sizeof(d)};
 for(DWORD i=0;SetupDiEnumDeviceInfo(a.h,i,&d);++i){
   wchar_t ids[2048]{};
   if(SetupDiGetDeviceRegistryPropertyW(a.h,&d,SPDRP_HARDWAREID,nullptr,(BYTE*)ids,sizeof(ids)-4,nullptr))
    for(auto p=ids;*p;p+=wcslen(p)+1)if(!_wcsicmp(hw,p)||!_wcsicmp(p,L"*FXVAD"))return true;
 }
 return false;
}
DWORD install(){
 SYSTEM_INFO si{};GetNativeSystemInfo(&si);
 if(si.wProcessorArchitecture!=PROCESSOR_ARCHITECTURE_AMD64)return ERROR_BAD_ENVIRONMENT;
 if(exists())return ERROR_ALREADY_EXISTS;
 wchar_t system[MAX_PATH];require(GetSystemDirectoryW(system,MAX_PATH)>0);
 GUID guid{};if(FAILED(CoCreateGuid(&guid)))return ERROR_GEN_FAILURE;
 wchar_t tag[64];StringFromGUID2(guid,tag,64);
 auto dir=fs::path(system).parent_path()/L"Temp"/(std::wstring(L"Sona-")+tag);
 require(CreateDirectoryW(dir.c_str(),nullptr));
 struct Cleanup{fs::path p;~Cleanup(){std::error_code ec;fs::remove_all(p,ec);}} cleanup{dir};
 for(auto f:files)fetch(dir,f);
 auto inf=dir/L"fxvad.inf";
 GUID cls{};wchar_t name[128];
 require(SetupDiGetINFClassW(inf.c_str(),&cls,name,128,nullptr));
 Set set{SetupDiCreateDeviceInfoList(&cls,nullptr)};
 require(set.h!=INVALID_HANDLE_VALUE);
 SP_DEVINFO_DATA dev{sizeof(dev)};
 require(SetupDiCreateDeviceInfoW(set.h,name,&cls,nullptr,nullptr,DICD_GENERATE_ID,&dev));
 require(SetupDiSetDeviceRegistryPropertyW(set.h,&dev,SPDRP_HARDWAREID,(const BYTE*)hw,sizeof(hw)));
 require(SetupDiCallClassInstaller(DIF_REGISTERDEVICE,set.h,&dev));
 BOOL restart=FALSE;
 if(!UpdateDriverForPlugAndPlayDevicesW(nullptr,hw,inf.c_str(),0,&restart)){
   DWORD code=GetLastError();
   SetupDiCallClassInstaller(DIF_REMOVE,set.h,&dev);
   return code?code:ERROR_INSTALL_FAILURE;
 }
 return restart?ERROR_SUCCESS_REBOOT_REQUIRED:0;
}
int wmain(int argc,wchar_t** argv){
 CoInitializeEx(nullptr,COINIT_APARTMENTTHREADED);
 if(argc==2 && !wcscmp(argv[1],L"--install")){
   try{return int(install());}catch(DWORD e){return int(e);}catch(...){return ERROR_INSTALL_FAILURE;}
 }
 if(argc!=2 || wcscmp(argv[1],L"--ensure"))return ERROR_INVALID_PARAMETER;
 try{if(exists())return 0;}catch(DWORD e){return int(e);}
 wchar_t path[MAX_PATH];
 if(!GetModuleFileNameW(nullptr,path,MAX_PATH))return 1;
 SHELLEXECUTEINFOW s{sizeof(s)};
 s.fMask=SEE_MASK_NOCLOSEPROCESS;s.lpVerb=L"runas";s.lpFile=path;s.lpParameters=L"--install";s.nShow=SW_HIDE;
 if(!ShellExecuteExW(&s))return GetLastError();
 WaitForSingleObject(s.hProcess,INFINITE);DWORD code=1;
 GetExitCodeProcess(s.hProcess,&code);CloseHandle(s.hProcess);
 return int(code);
}
