import { CarPartId } from '../types/simulation';

export interface CarPartInfo {
  id: CarPartId;
  name: string;
  roleSummary: string;
  plainEnglish: string;
  controlledBy: string[];
  engineeringTip: string;
}

export const CAR_PARTS_INFO: Record<CarPartId, CarPartInfo> = {
  'front-wing': {
    id: 'front-wing',
    name: 'Front Wing Assembly',
    roleSummary: 'Generates front axle downforce & directs airflow',
    plainEnglish:
      'The front wing is the first part of the car to slice through the air. Angled flaps push the front tires down onto the asphalt for sharper steering into corners, while guiding clean airflow toward the floor and sidepods.',
    controlledBy: ['Front Wing Angle slider'],
    engineeringTip:
      'Increase Front Wing Angle if the car feels hesitant turning into slow and medium corners; reduce it to trim drag on long straights.',
  },
  'rear-wing': {
    id: 'rear-wing',
    name: 'Rear Wing & Beam Plane',
    roleSummary: 'Stabilizes the rear axle & creates primary aero drag',
    plainEnglish:
      'Acting like an upside-down airplane wing, the rear wing presses the rear tires into the road so the car can accelerate hard and stay planted in fast sweepers. Because it sits in clean high-speed air, steeper angles create large drag penalties.',
    controlledBy: ['Rear Wing Angle slider'],
    engineeringTip:
      'Remember the speed-squared rule: doubling speed quadruples both downforce and drag from the rear wing!',
  },
  floor: {
    id: 'floor',
    name: 'Venturi Underbody Floor & Diffuser',
    roleSummary: 'Produces the majority of downforce with minimal drag',
    plainEnglish:
      'Shaped tunnels underneath the car speed up air flowing under the chassis, creating low pressure that sucks the car toward the track. The upswept rear diffuser expands that air smoothly back to ambient pressure.',
    controlledBy: ['Suspension Stiffness slider'],
    engineeringTip:
      'Stiffer suspension keeps the floor closer to its ideal height at 300 km/h, boosting downforce efficiency without adding wing drag.',
  },
  sidepods: {
    id: 'sidepods',
    name: 'Undercut Sidepods & Cooling Louvers',
    roleSummary: 'Cools the power unit & channels air to the rear diffuser',
    plainEnglish:
      'Sidepods house the radiators that cool the hybrid power unit and electronics. Their sculpted undercut carves a clean channel along the floor edges so fast air reaches the rear beam wing and diffuser.',
    controlledBy: ['Aerodynamic Flow (Wind Tunnel)'],
    engineeringTip:
      'In Wind Tunnel view, switch to Smoke or Streamline mode to watch air speed accelerate around the undercut!',
  },
  suspension: {
    id: 'suspension',
    name: 'Pushrod Double-Wishbone Suspension',
    roleSummary: 'Controls ride height, weight transfer & mechanical traction',
    plainEnglish:
      'Carbon wishbones and internal torsion springs connect the wheels to the chassis. Softer settings let the tires absorb bumps and find grip in rain; stiffer settings keep the aerodynamic floor stable in fast corners.',
    controlledBy: ['Suspension Stiffness slider'],
    engineeringTip:
      'Try lowering Suspension Stiffness when you turn up Track Wetness—softer springs help tires maintain grip on slippery asphalt.',
  },
  brakes: {
    id: 'brakes',
    name: 'Carbon Brake Discs & Calipers',
    roleSummary: 'Converts kinetic energy into stopping power (up to 5G)',
    plainEnglish:
      'Ventilated carbon-carbon discs glow white-hot under heavy braking from 310 km/h into tight hairpins. Engineers shift Brake Balance forward or rearward to balance front and rear tire grip while slowing down.',
    controlledBy: ['Brake Balance slider'],
    engineeringTip:
      'If Brake Balance goes too far forward (above ~60% front), the front tires lock up, lengthening stopping distance and spiking front tire heat!',
  },
  tires: {
    id: 'tires',
    name: 'Racing Tires & Compound Selection',
    roleSummary: 'The only four contact patches connecting the car to the track',
    plainEnglish:
      'Every drop of engine torque, braking force, and cornering grip flows through four palm-sized tire patches. Softer compounds grip harder but wear faster; treaded Intermediates and Full Wets evacuate water when it rains.',
    controlledBy: ['Tire Compound selector', 'Tire Pressure slider', 'Track Wetness slider'],
    engineeringTip:
      'Keep tire temperatures inside their colored operating window—cold or overheated tires lose significant grip.',
  },
};
