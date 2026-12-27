export const AMENITIES: Record<
  string,
  { id: string; name: string; description: string }
> = {
  wifi: {
    id: "wifi",
    name: "High-Speed WiFi",
    description: "Complimentary high-speed wireless internet access throughout the property",
  },
  tv: {
    id: "tv",
    name: "Smart TV",
    description: "55-inch 4K smart TV with streaming services",
  },
  minibar: {
    id: "minibar",
    name: "Minibar",
    description: "Fully stocked minibar with premium beverages and snacks",
  },
  aircon: {
    id: "aircon",
    name: "Climate Control",
    description: "Individual climate control system",
  },
  safe: {
    id: "safe",
    name: "In-room Safe",
    description: "Electronic in-room safe large enough for laptops",
  },
  workspace: {
    id: "workspace",
    name: "Workspace",
    description: "Ergonomic workstation with desk and chair",
  },
  lounge: {
    id: "lounge",
    name: "Executive Lounge",
    description: "Access to exclusive executive lounge with complimentary refreshments",
  },
  bathtub: {
    id: "bathtub",
    name: "Luxury Bathtub",
    description: "Deep soaking bathtub with premium bath products",
  },
  coffeemachine: {
    id: "coffeemachine",
    name: "Coffee Machine",
    description: "Nespresso coffee machine with complimentary pods",
  },
  kitchen: {
    id: "kitchen",
    name: "Kitchenette",
    description: "Fully equipped kitchenette with high-end appliances",
  },
  balcony: {
    id: "balcony",
    name: "Private Balcony",
    description: "Private balcony with outdoor seating",
  },
  butler: {
    id: "butler",
    name: "Butler Service",
    description: "Dedicated butler service available 24/7",
  },
  projector: {
    id: "projector",
    name: "Projector & Screen",
    description: "High-definition projector with motorized screen",
  },
  videoconference: {
    id: "videoconference",
    name: "Video Conferencing",
    description: "Advanced video conferencing equipment",
  },
  catering: {
    id: "catering",
    name: "Catering Services",
    description: "Custom catering options available",
  },
  stage: {
    id: "stage",
    name: "Built-in Stage",
    description: "Professional stage with sound and lighting systems",
  },
  lighting: {
    id: "lighting",
    name: "Customizable Lighting",
    description: "Fully customizable professional lighting system",
  },
};

export function getAmenityList(ids: string[]) {
  return ids.map((id) => AMENITIES[id]).filter(Boolean);
}
