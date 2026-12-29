export interface Surface {
  /** Peak friction relative to dry asphalt. */
  grip: number;
  /** Slip at which the tyre reaches its peak force. Loose ground needs more slip. */
  peakSlip: number;
  /** Fraction of the peak force that remains when the tyre slides completely. */
  slideRatio: number;
  /** Rolling resistance coefficient: resisting force divided by load. */
  rollingResistance: number;
}

/** Starting values from the GDD (section 4.3), subject to calibration by the creator. */
export const SURFACES = {
  asphalt: { grip: 1, peakSlip: 0.1, slideRatio: 0.8, rollingResistance: 0.013 },
  packedDirt: { grip: 0.75, peakSlip: 0.16, slideRatio: 0.9, rollingResistance: 0.025 },
  gravel: { grip: 0.6, peakSlip: 0.25, slideRatio: 0.95, rollingResistance: 0.04 },
  wetDirt: { grip: 0.5, peakSlip: 0.22, slideRatio: 0.92, rollingResistance: 0.05 },
  sand: { grip: 0.5, peakSlip: 0.3, slideRatio: 0.97, rollingResistance: 0.12 },
  snow: { grip: 0.35, peakSlip: 0.25, slideRatio: 0.95, rollingResistance: 0.05 },
  /** Ground beside the road: pasture over loose earth. */
  grass: { grip: 0.5, peakSlip: 0.25, slideRatio: 0.93, rollingResistance: 0.09 },
  ice: { grip: 0.15, peakSlip: 0.08, slideRatio: 0.8, rollingResistance: 0.013 },
} as const satisfies Record<string, Surface>;

export type SurfaceName = keyof typeof SURFACES;
export const SURFACE_NAMES = Object.keys(SURFACES) as SurfaceName[];
