import React, { useEffect, useState, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useAuthStore } from "@/store/use-auth-store";
import io from "socket.io-client";
import { 
  Users, 
  MapPin, 
  Navigation, 
  Zap, 
  Battery, 
  Clock, 
  ChevronRight,
  Maximize2,
  MousePointer2
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

// Fix Leaflet marker icons
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png",
});

const vehicleIcon = (color: string) => L.divIcon({
  html: `
    <div class="relative flex items-center justify-center">
      <div class="absolute w-10 h-10 bg-${color}-500/20 rounded-full animate-ping"></div>
      <div class="relative w-8 h-8 bg-${color}-500 rounded-full border-2 border-white flex items-center justify-center shadow-lg transform rotate-45">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="transform -rotate-45">
          <path d="M5 12h14"></path>
          <path d="m12 5 7 7-7 7"></path>
        </svg>
      </div>
    </div>
  `,
  className: "",
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

function MapResizer() {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
  }, [map]);
  return null;
}

export default function LiveTracking() {
  const { token, user } = useAuthStore();
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [positions, setPositions] = useState<Record<string, any>>({});
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const socketRef = useRef<any>(null);

  useEffect(() => {
    const initData = async () => {
      try {
        const [vRes, pRes] = await Promise.all([
          fetch("/api/vehicles", { headers: { Authorization: `Bearer ${token}` } }),
          fetch("/api/positions/latest", { headers: { Authorization: `Bearer ${token}` } })
        ]);

        const vData = await vRes.json();
        const pData = await pRes.json();

        setVehicles(vData);
        const posMap: Record<string, any> = {};
        pData.forEach((p: any) => {
          posMap[p.device_id] = p;
        });
        setPositions(posMap);
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    };

    if (token) initData();

    // Socket.io
    socketRef.current = io();
    socketRef.current.emit("join_tenant", user?.tenant_id);

    socketRef.current.on("position_update", (data) => {
      setPositions(prev => ({
        ...prev,
        [data.deviceId]: data
      }));
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, [token, user]);

  const sortedVehicles = vehicles.filter(v => 
    v.name.toLowerCase().includes(search.toLowerCase()) || 
    v.plate?.toLowerCase().includes(search.toLowerCase())
  );

  if (isLoading) return <div className="h-full bg-slate-50 flex items-center justify-center"><Skeleton className="w-[90%] h-[90%] rounded-2xl" /></div>;

  return (
    <div className="h-full flex relative">
      {/* Sidebar Overlay */}
      <div className="absolute top-4 left-4 z-[1000] flex flex-col gap-4 w-80">
        <Card className="p-2 border-none shadow-xl bg-white/95 backdrop-blur">
          <Input 
            placeholder="Buscar veículo..." 
            className="flex-1 bg-slate-50"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </Card>

        <Card className="border-none shadow-xl bg-white/95 backdrop-blur flex-1 max-h-[calc(100vh-200px)] flex flex-col">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold flex items-center gap-2">
              <Navigation className="w-4 h-4 text-blue-500" />
              Frota Online
            </h3>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              {vehicles.length} Ativos
            </Badge>
          </div>
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-1">
              {sortedVehicles.map(v => {
                const pos = positions[v.device_id];
                const isSelected = selectedVehicle === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => setSelectedVehicle(v.id)}
                    className={cn(
                      "w-full text-left p-3 rounded-xl transition-all group flex items-center gap-3",
                      isSelected ? "bg-blue-50 border border-blue-100" : "hover:bg-slate-50 border border-transparent"
                    )}
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                      isSelected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
                    )}>
                      <Users className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">{v.name}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <Badge variant="outline" className="text-[10px] h-4 px-1">{v.plate}</Badge>
                        {pos && (
                          <span className="text-[10px] text-slate-400 font-mono">
                            {pos.speed.toFixed(0)}km/h
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className={cn("w-4 h-4 text-slate-300 transition-transform", isSelected && "rotate-90 text-blue-500")} />
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        </Card>
      </div>

      {/* Selected Vehicle Info Overlay */}
      {selectedVehicle && (
        <div className="absolute top-4 right-4 z-[1000] w-80 animate-in fade-in slide-in-from-right-4">
          <Card className="border-none shadow-2xl bg-slate-900 text-white p-6 overflow-hidden relative">
            <div className="relative z-10 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-xl font-bold">
                    {vehicles.find(v => v.id === selectedVehicle)?.name}
                  </h2>
                  <p className="text-slate-400 text-sm font-mono tracking-widest uppercase">
                    {vehicles.find(v => v.id === selectedVehicle)?.plate}
                  </p>
                </div>
                <button 
                  onClick={() => setSelectedVehicle(null)}
                  className="p-1 hover:bg-white/10 rounded-lg"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>

              {positions[vehicles.find(v => v.id === selectedVehicle)?.device_id] && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white/5 rounded-xl p-3">
                    <p className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">Velocidade</p>
                    <div className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-amber-400" />
                      <span className="text-lg font-bold">
                        {positions[vehicles.find(v => v.id === selectedVehicle)?.device_id].speed.toFixed(1)} <span className="text-xs font-normal text-slate-400">km/h</span>
                      </span>
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3">
                    <p className="text-slate-400 text-[10px] uppercase font-bold tracking-wider mb-1">Bateria</p>
                    <div className="flex items-center gap-2">
                      <Battery className="w-4 h-4 text-emerald-400" />
                      <span className="text-lg font-bold">
                        {positions[vehicles.find(v => v.id === selectedVehicle)?.device_id].battery || 100}%
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-white/10 pt-4">
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-200">São Paulo, SP</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="w-4 h-4 text-slate-400" />
                  <span className="text-slate-200">
                    Último sinal: {new Date(positions[vehicles.find(v => v.id === selectedVehicle)?.device_id]?.timestamp || Date.now()).toLocaleTimeString()}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4">
                <Button size="sm" className="bg-blue-600 hover:bg-blue-500 font-bold">Ver Histórico</Button>
                <Button size="sm" variant="outline" className="border-white/20 hover:bg-white/10 font-bold">Detalhes</Button>
              </div>
            </div>
            {/* Background pattern */}
            <Users className="absolute -bottom-10 -left-10 w-40 h-40 text-blue-500/10 rotate-12" />
          </Card>
        </div>
      )}

      {/* Full Map */}
      <div className="w-full h-full">
        <MapContainer
          center={[-23.5505, -46.6333]}
          zoom={13}
          zoomControl={false}
          className="w-full h-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapResizer />
          
          {Object.entries(positions).map(([deviceId, pos]: [string, any]) => {
            const vehicle = vehicles.find(v => v.device_id === deviceId);
            if (!vehicle) return null;
            return (
              <Marker 
                key={deviceId} 
                position={[pos.latitude, pos.longitude]}
                icon={vehicleIcon(pos.speed > 5 ? "blue" : "emerald")}
                eventHandlers={{
                  click: () => setSelectedVehicle(vehicle.id)
                }}
              >
                <Popup>
                  <div className="p-1">
                    <p className="font-bold">{vehicle.name}</p>
                    <p className="text-xs text-slate-500">{pos.speed.toFixed(1)} km/h</p>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {/* Floating Controls */}
      <div className="absolute bottom-6 right-6 z-[1000] flex flex-col gap-2">
        <Button variant="outline" size="icon" className="h-10 w-10 rounded-full shadow-lg bg-white/90 backdrop-blur">
          <MousePointer2 className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" className="h-10 w-10 rounded-full shadow-lg bg-white/90 backdrop-blur">
          <Users className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
