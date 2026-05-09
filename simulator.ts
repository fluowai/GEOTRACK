import axios from 'axios';

const API_URL = 'http://localhost:3000/api/tracking/positions';
const DEVICE_ID = 'device-1';
const IMEI = '123456789012345';

// Path: São Paulo streets
const path = [
  [-23.5505, -46.6333],
  [-23.5515, -46.6343],
  [-23.5525, -46.6353],
  [-23.5535, -46.6363],
  [-23.5545, -46.6373],
  [-23.5555, -46.6383],
  [-23.5565, -46.6393],
  [-23.5575, -46.6403],
  [-23.5585, -46.6413],
  [-23.5595, -46.6423],
  [-23.5605, -46.6433],
  [-23.5615, -46.6443],
  [-23.5625, -46.6453],
  [-23.5635, -46.6463],
  [-23.5645, -46.6473],
];

let currentIndex = 0;

async function sendPosition() {
  const [lat, lng] = path[currentIndex];
  
  try {
    const payload = {
      deviceId: DEVICE_ID,
      imei: IMEI,
      latitude: lat,
      longitude: lng,
      speed: 40 + Math.random() * 20,
      heading: 180,
      battery: 85 - (currentIndex * 0.5),
      ignition: true,
      timestamp: new Date().toISOString()
    };
    
    await axios.post(API_URL, payload);
    console.log(`[SIMULATOR] Position sent: ${lat}, ${lng}`);
    
    currentIndex = (currentIndex + 1) % path.length;
  } catch (error) {
    console.error('[SIMULATOR] Error sending position:', error.message);
  }
}

// Start simulation every 3 seconds
console.log('[SIMULATOR] Starting GPS simulation...');
setInterval(sendPosition, 3000);
