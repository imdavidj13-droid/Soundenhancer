#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <stdexcept>

namespace sona {
struct Profile {
    bool enabled=true, eq=true;
    std::array<double,10> bands{};
    double bass=0, clarity=0, space=0, boost=0;
};

class Filter {
    double b0=1,b1=0,b2=0,a1=0,a2=0;
    double z1[2]{},z2[2]{};
public:
    void tune(double rate,double hz,double db,double q,bool shelf=false) {
        *this=Filter{};
        if (db==0 || hz>=rate*.49) return;
        const double w=6.283185307179586*hz/rate,c=std::cos(w),A=std::pow(10.,db/40.);
        const double alpha=std::sin(w)/(2*q);
        if (shelf) {
            const double r=2*std::sqrt(A)*alpha, p=A+1,m=A-1,d=p+m*c+r;
            b0=A*(p-m*c+r)/d; b1=2*A*(m-p*c)/d; b2=A*(p-m*c-r)/d;
            a1=-2*(m+p*c)/d; a2=(p+m*c-r)/d;
        } else {
            const double d=1+alpha/A;
            b0=(1+alpha*A)/d; b1=a1=-2*c/d; b2=(1-alpha*A)/d; a2=(1-alpha/A)/d;
        }
    }
    double tick(double x,int ch) noexcept {
        const double y=b0*x+z1[ch];
        z1[ch]=b1*x-a1*y+z2[ch]; z2[ch]=b2*x-a2*y;
        return y;
    }
};

// One processor per stereo stream. Configure off the audio thread before start.
class Processor {
    std::array<Filter,12> filters{};
    double gain=1,width=0,limit=1,release=0;
    bool enabled=false;
public:
    Processor(double rate,const Profile& p) {
        if (!(rate>=32000 && rate<=384000)) throw std::invalid_argument("sample rate");
        auto checked=[](double n,double lo,double hi){
            if (!(n>=lo && n<=hi)) throw std::invalid_argument("control out of range");
            return n;
        };
        enabled=p.enabled;
        constexpr int hz[]={32,64,125,250,500,1000,2000,4000,8000,16000};
        double peak=0;
        for(int i=0;i<10;i++){
            double v=p.eq?checked(p.bands[i],-12,12):0;
            filters[i].tune(rate,hz[i],v,1.41);
            peak=std::max(peak,v);
        }
        const double bass=.06*checked(p.bass,0,100),clarity=.06*checked(p.clarity,0,100);
        filters[10].tune(rate,105,bass,.70710678118,true);
        filters[11].tune(rate,3200,clarity,.85);
        width=checked(p.space,0,100)/500;
        gain=std::pow(10.,(.06*checked(p.boost,0,100)-peak-std::max(bass,clarity))/20)/(1+2*width);
        release=1-std::exp(-1/(.075*rate));
    }
    void process(float* stereo,std::size_t frames) noexcept {
        if (!enabled) return;
        for(std::size_t i=0;i<frames;i++,stereo+=2){
            double l=std::isfinite(stereo[0])?stereo[0]*gain:0;
            double r=std::isfinite(stereo[1])?stereo[1]*gain:0;
            for(auto& f:filters){l=f.tick(l,0);r=f.tick(r,1);}
            const double side=(l-r)*width;
            l+=side; r-=side;
            const double peak=std::max(std::abs(l),std::abs(r));
            limit=std::min(limit+(1-limit)*release,peak>.99?.99/peak:1.);
            stereo[0]=float(l*limit); stereo[1]=float(r*limit);
        }
    }
};
}
