import React, { useEffect, useState } from "react";
import { useAuthStore } from "@/store/use-auth-store";
import { 
  Car, 
  Wifi, 
  WifiOff, 
  CircleDot, 
  AlertTriangle, 
  MapPin, 
  TrendingUp,
  Activity
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Dashboard() {
  const { token } = useAuthStore();
  const [stats, setStats] = useState({
    total: 0,
    online: 0,
    offline: 0,
    moving: 0,
    stopped: 0,
    activeAlerts: 0
  });
  const [latestPositions, setLatestPositions] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [vehiclesRes, positionsRes] = await Promise.all([
          fetch("/api/vehicles", { headers: { Authorization: `Bearer ${token}` } }),
          fetch("/api/positions/latest", { headers: { Authorization: `Bearer ${token}` } })
        ]);

        const vehicles = await vehiclesRes.json();
        const positions = await positionsRes.json();

        setLatestPositions(positions);
        
        // Mocking some stats derived from vehicles and positions
        setStats({
          total: vehicles.length,
          online: vehicles.filter((v: any) => v.status === 'online').length || vehicles.length,
          offline: vehicles.filter((v: any) => v.status === 'offline').length || 0,
          moving: positions.filter((p: any) => p.speed > 5).length,
          stopped: positions.filter((p: any) => p.speed <= 5).length,
          activeAlerts: 2 // Mock
        });
      } catch (error) {
        console.error("Failed to fetch dashboard data", error);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) fetchData();
  }, [token]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const statCards = [
    { title: "Total de Veículos", value: stats.total, icon: Car, color: "text-blue-600", bg: "bg-blue-50" },
    { title: "Veículos Online", value: stats.online, icon: Wifi, color: "text-emerald-600", bg: "bg-emerald-50" },
    { title: "Em Movimento", value: stats.moving, icon: TrendingUp, color: "text-amber-600", bg: "bg-amber-50" },
    { title: "Alertas Ativos", value: stats.activeAlerts, icon: AlertTriangle, color: "text-rose-600", bg: "bg-rose-50" },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((stat, i) => (
          <Card key={i} className="border-none shadow-sm hover:shadow-md transition-shadow">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500 mb-1">{stat.title}</p>
                  <h3 className="text-3xl font-bold text-slate-900">{stat.value}</h3>
                </div>
                <div className={cn("p-3 rounded-xl", stat.bg)}>
                  <stat.icon className={cn("w-6 h-6", stat.color)} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl flex items-center gap-2">
              <Activity className="w-5 h-5 text-blue-500" />
              Atividade da Frota
            </CardTitle>
            <CardDescription>Resumo das últimas atualizações enviadas pelos dispositivos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {latestPositions.map((pos, i) => (
                <div key={i} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl hover:bg-slate-100 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="p-2 bg-white rounded-lg border border-slate-200">
                      <Car className="w-6 h-6 text-slate-600" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">Veículo {pos.vehicle_id || pos.device_id}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {pos.latitude.toFixed(4)}, {pos.longitude.toFixed(4)}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant={pos.speed > 5 ? "default" : "secondary"} className="mb-1">
                      {pos.speed > 5 ? "Em Movimento" : "Parado"}
                    </Badge>
                    <p className="text-xs text-slate-400 font-mono">
                      {new Date(pos.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              ))}
              {latestPositions.length === 0 && (
                <div className="py-12 text-center">
                  <CircleDot className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                  <p className="text-slate-500">Nenhuma posição registrada ainda.</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">Status dos Dispositivos</CardTitle>
            <CardDescription>Conectividade em tempo real</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div className="flex items-center justify-between p-4 border border-emerald-100 bg-emerald-50/30 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-emerald-100 rounded-lg">
                    <Wifi className="w-5 h-5 text-emerald-600" />
                  </div>
                  <span className="font-medium text-emerald-900">Dispositivos Online</span>
                </div>
                <span className="text-2xl font-bold text-emerald-600">{stats.online}</span>
              </div>
              
              <div className="flex items-center justify-between p-4 border border-rose-100 bg-rose-50/30 rounded-2xl">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-rose-100 rounded-lg">
                    <WifiOff className="w-5 h-5 text-rose-600" />
                  </div>
                  <span className="font-medium text-rose-900">Dispositivos Offline</span>
                </div>
                <span className="text-2xl font-bold text-rose-600">{stats.offline}</span>
              </div>

              <Separator />

              <div className="bg-slate-900 rounded-2xl p-6 text-white overflow-hidden relative">
                <div className="relative z-10">
                  <p className="text-slate-400 text-xs font-medium uppercase tracking-widest mb-1">Dica Pro</p>
                  <p className="text-sm font-medium leading-relaxed">
                    Você pode configurar notificações via WhatsApp para alertas de excesso de velocidade.
                  </p>
                  <Button variant="link" className="text-blue-400 p-0 h-auto text-xs mt-2 no-underline hover:underline">
                    Configurar agora
                  </Button>
                </div>
                <Activity className="absolute -bottom-6 -right-6 w-32 h-32 text-white/5 rotate-12" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
