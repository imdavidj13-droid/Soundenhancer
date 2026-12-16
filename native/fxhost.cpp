// Sona control host, 2026-12-16. AGPL-3.0. See NOTICE.md.
#define NOMINMAX
#include <windows.h>
#include <mmdeviceapi.h>
#include <propsys.h>

#include <wrl/client.h>
#include <string>
#include <iostream>
#include <sstream>
#include <thread>
#include <mutex>
#include <atomic>
#include <vector>
#include <set>
#include <cmath>
#include "AudioPassthru.h"
using Microsoft::WRL::ComPtr;
std::atomic<bool> done=false;
std::mutex lockIn;
std::string latest,selection;
void receive(){
    std::string s;
    while(std::getline(std::cin,s)){
        if(s=="quit")break;
        std::lock_guard<std::mutex> guard(lockIn);
        if(s.rfind("output ",0)==0)selection=s.substr(7);
        else latest=s;
    }
    done=true;
}
std::string utf8(const std::wstring& s){
    int n=WideCharToMultiByte(CP_UTF8,0,s.data(),int(s.size()),nullptr,0,nullptr,nullptr);
    std::string b(n,' ');
    WideCharToMultiByte(CP_UTF8,0,s.data(),int(s.size()),b.data(),n,nullptr,nullptr);
    for(auto& c:b)if(c=='\t'||c=='\r'||c=='\n')c=' ';
    return b;
}
int checkDevice(){
    ComPtr<IMMDeviceEnumerator> e;
    if(FAILED(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(&e))))return 2;
    ComPtr<IMMDeviceCollection> list;
    if(FAILED(e->EnumAudioEndpoints(eRender,DEVICE_STATE_ACTIVE,&list)))return 2;
    UINT count=0;list->GetCount(&count);
    for(UINT i=0;i<count;++i){
        ComPtr<IMMDevice> device;ComPtr<IPropertyStore> props;
        if(FAILED(list->Item(i,&device))||FAILED(device->OpenPropertyStore(STGM_READ,&props)))continue;
        PROPVARIANT v{};
        const PROPERTYKEY friendly={{0xa45c254e,0xdf1c,0x4efd,{0x80,0x20,0x67,0xd1,0x46,0xa8,0x50,0xe0}},14};
        props->GetValue(friendly,&v);
        bool match=v.vt==VT_LPWSTR && wcsstr(v.pwszVal,L"FxSound Audio Enhancer");
        PropVariantClear(&v);
        if(match)return 0;
    }
    return 3;
}
void applyProfile(DfxDsp& dsp,const std::string& line){
    std::istringstream in(line);
    int power,eq;float v[15];
    if(!(in>>power>>eq))return;
    for(int i=0;i<15;++i)
        if(!(in>>v[i])||!std::isfinite(v[i])||(i<5?(v[i]<0||v[i]>100):std::abs(v[i])>12))return;
    dsp.setEffectValue(DfxDsp::Bass,v[0]/10);
    dsp.setEffectValue(DfxDsp::Fidelity,v[1]/10);
    dsp.setEffectValue(DfxDsp::Surround,v[2]/10);
    dsp.setEffectValue(DfxDsp::DynamicBoost,v[3]/10);
    dsp.setEffectValue(DfxDsp::Ambience,v[4]/10);
    for(int i=0;i<10;i++)dsp.setEqBandBoostCut(i,v[5+i]);
    dsp.eqOn(eq!=0);dsp.powerOn(power!=0);
    std::cout<<"applied "<<power<<std::endl;
}
struct Restore {
    AudioPassthru& route;
    ~Restore(){route.restoreDefaultPlaybackDevice();}
};
int run(){
    std::string first;
    if(!std::getline(std::cin,first)||first=="quit")return 0;
    DfxDsp dsp;
    AudioPassthru route;
    if(route.init()!=0)return 4;
    Restore restore{route};
    route.setDspProcessingModule(&dsp);
    dsp.setNumBands(10);
    const float hz[]={32,64,125,250,500,1000,2000,4000,8000,16000};
    for(int i=0;i<10;++i)dsp.setEqBandFrequency(i,hz[i]);
    applyProfile(dsp,first);
    route.mute(false);
    std::thread reader(receive);
    int tick=0;
    std::string last,previousOutput;
    std::set<std::string> previousDevices;
    bool initial=true;
    while(!done){
        std::string profile,target;
        {std::lock_guard<std::mutex> g(lockIn);profile.swap(latest);target.swap(selection);}
        if(!profile.empty())applyProfile(dsp,profile);
        route.processTimer();
        if(++tick%10==1||!target.empty()){
            std::ostringstream row;
            row<<"devices";
            auto devices=route.getSoundDevices();
            std::set<std::string> active;
            std::string current,added;
            int additions=0;
            for(auto& d:devices){
                if(!d.isRealDevice||d.isDFXDevice||d.deviceNumChannel<2)continue;
                auto id=utf8(d.pwszID);
                active.insert(id);
                if(d.isTargetedRealPlaybackDevice)current=id;
                if(!previousDevices.count(id)){added=id;++additions;}
            }
            // Honour manual selection first. Avoid guessing on a bulk device refresh.
            if(target.empty()&&!initial&&additions==1)target=added;
            if(target.empty()&&!previousOutput.empty()&&!active.count(previousOutput)&&current.empty()&&!active.empty())
                target=*active.begin();
            if(!current.empty())previousOutput=current;
            previousDevices.swap(active);
            initial=false;
            for(auto& d:devices){
                if(!d.isRealDevice||d.isDFXDevice||d.deviceNumChannel<2)continue;
                auto id=utf8(d.pwszID);
                if(id==target && !d.isTargetedRealPlaybackDevice)route.setAsPlaybackDevice(d);
                row<<'\t'<<id<<'\t'<<utf8(d.deviceFriendlyName)<<'\t'<<int(d.isTargetedRealPlaybackDevice);
            }
            if(row.str()!=last){last=row.str();std::cout<<last<<std::endl;}
            std::cout<<"audio "<<route.isPlaybackDeviceAvailable()<<" "<<dsp.getTotalAudioProcessedTime()<<std::endl;
        }
        Sleep(100);
    }
    reader.join();
    return 0;
}
int main(int argc,char** argv){
    if(FAILED(CoInitializeEx(nullptr,COINIT_MULTITHREADED)))return 2;
    CoInitializeSecurity(nullptr,-1,nullptr,nullptr,RPC_C_AUTHN_LEVEL_DEFAULT,RPC_C_IMP_LEVEL_IMPERSONATE,nullptr,EOAC_NONE,nullptr);
    int result=checkDevice();
    if(!result&&argc==1)result=run();
    CoUninitialize();
    return result;
}
