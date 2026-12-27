export function DiningPage() {
  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container max-w-4xl">
        <h1 className="font-serif text-4xl font-bold text-secondary-900 mb-4">
          Fine Dining & Lounges
        </h1>
        <p className="text-secondary-600 text-lg mb-8">
          Savor seasonal culinary artistry crafted by our Michelin-trained chefs.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="card p-6">
            <h2 className="font-serif text-2xl font-semibold mb-2">
              The Aurelia Restaurant
            </h2>
            <p className="text-secondary-600 text-sm mb-3">
              Contemporary tasting menus, dry-aged cuts, and curated wine pairings.
            </p>
            <p className="text-xs text-secondary-500">
              Open Daily • Breakfast 06:30–10:30 • Dinner 18:00–23:00
            </p>
          </div>
          <div className="card p-6">
            <h2 className="font-serif text-2xl font-semibold mb-2">
              Skyline Rooftop Lounge
            </h2>
            <p className="text-secondary-600 text-sm mb-3">
              Craft cocktails, artisanal tapas, and panoramic city views.
            </p>
            <p className="text-xs text-secondary-500">
              Open Daily • 16:00–01:00
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GalleryPage() {
  const photos = [
    "https://images.pexels.com/photos/258154/pexels-photo-258154.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/164595/pexels-photo-164595.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/276671/pexels-photo-276671.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/1579253/pexels-photo-1579253.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/1405528/pexels-photo-1405528.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/260928/pexels-photo-260928.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ];
  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container">
        <h1 className="font-serif text-4xl font-bold text-secondary-900 mb-8 text-center">
          LuxeStay Gallery
        </h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {photos.map((src, i) => (
            <div key={i} className="card overflow-hidden h-64">
              <img
                src={src}
                alt={`LuxeStay gallery ${i + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PolicyPage({
  title,
  items,
}: {
  title: string;
  items: { heading: string; body: string }[];
}) {
  return (
    <div className="py-16 bg-gray-50 min-h-screen">
      <div className="container max-w-3xl bg-white rounded-lg p-8 shadow-sm">
        <h1 className="font-serif text-3xl font-bold text-secondary-900 mb-6">
          {title}
        </h1>
        <div className="space-y-6">
          {items.map((item, idx) => (
            <div key={idx}>
              <h2 className="font-serif text-xl font-semibold text-secondary-900 mb-2">
                {item.heading}
              </h2>
              <p className="text-secondary-600 text-sm leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
