export const VEHICLES = [
  { value: "2wheeler", label: "2-wheeler", icon: "🏍️" },
  { value: "4wheeler", label: "4-wheeler", icon: "🚗" },
  { value: "auto", label: "Auto", icon: "🛺" },
] as const;

export type VehicleType = (typeof VEHICLES)[number]["value"];

export function parseVehicle(value: unknown): VehicleType | null {
  return value === "2wheeler" || value === "4wheeler" || value === "auto" ? value : null;
}

export function vehicleLabel(value: unknown): string {
  return VEHICLES.find((vehicle) => vehicle.value === value)?.label ?? "Vehicle not specified";
}