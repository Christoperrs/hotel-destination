import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Star, Wifi, Utensils, Sparkles, Calendar, Users } from "lucide-react";
import { Room, Review } from "../types";
import { apiFetch } from "../lib/api";
import { getAmenityList } from "../data/amenities";

export function HomePage() {
  const [featuredRooms, setFeaturedRooms] = useState<Room[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState("2");
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch<Room[]>("/api/rooms?featured=true")
      .then((data) => setFeaturedRooms(data.slice(0, 3)))
      .catch(console.error);

    apiFetch<Review[]>("/api/reviews")
      .then((data) => setReviews(data.slice(0, 3)))
      .catch(console.error);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (checkIn) params.set("checkIn", checkIn);
    if (checkOut) params.set("checkOut", checkOut);
    if (guests) params.set("guests", guests);
    navigate(`/rooms?${params.toString()}`);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="relative bg-secondary-900 text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-40"
          style={{
            backgroundImage:
              "url('https://images.pexels.com/photos/258154/pexels-photo-258154.jpeg?auto=compress&cs=tinysrgb&w=1600')",
          }}
        />
        <div className="relative container py-28 md:py-36">
          <div className="max-w-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-accent-500/20 text-accent-300 text-sm font-medium mb-4 border border-accent-500/30">
              Luxury Hospitality Redefined
            </span>
            <h1 className="font-serif text-4xl md:text-6xl font-bold leading-tight mb-6">
              Your Sanctuary of Timeless Elegance
            </h1>
            <p className="text-lg text-secondary-100 mb-8 leading-relaxed">
              Discover refined suites, world-class dining, and bespoke concierge service at LuxeStay Hotel.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link to="/rooms" className="btn btn-accent">
                Explore Rooms
              </Link>
              <Link
                to="/booking"
                className="btn bg-white/10 text-white border border-white/30 hover:bg-white/20"
              >
                Book Your Stay
              </Link>
            </div>
          </div>

          {/* Search Bar */}
          <form
            onSubmit={handleSearch}
            className="mt-12 bg-white text-secondary-800 rounded-lg shadow-elegant p-4 md:p-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-secondary-500 mb-1">
                <Calendar size={14} className="inline mr-1" /> Check-in
              </label>
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="input py-2.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-secondary-500 mb-1">
                <Calendar size={14} className="inline mr-1" /> Check-out
              </label>
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="input py-2.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-secondary-500 mb-1">
                <Users size={14} className="inline mr-1" /> Guests
              </label>
              <select
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="input py-2.5"
              >
                <option value="1">1 Guest</option>
                <option value="2">2 Guests</option>
                <option value="3">3 Guests</option>
                <option value="4">4 Guests</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary w-full py-3">
              Check Availability
            </button>
          </form>
        </div>
      </section>

      {/* Featured Accommodations */}
      <section className="py-20 bg-gray-50">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <h2 className="font-serif text-3xl md:text-4xl font-bold text-secondary-900 mb-4">
              Exceptional Accommodations
            </h2>
            <p className="text-secondary-600 text-lg">
              Discover our handpicked selection of premium rooms and suites, designed for the ultimate comfort and luxury experience.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {featuredRooms.map((room) => {
              const roomAmenities = getAmenityList(room.amenities.slice(0, 4));
              return (
                <div key={room.id} className="card group flex flex-col">
                  <div className="relative overflow-hidden h-64">
                    <img
                      src={room.images[0]}
                      alt={room.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    <div className="absolute top-4 right-4 bg-accent-500 text-white text-sm font-medium px-3 py-1 rounded-full">
                      {room.type === "bedroom"
                        ? "Room"
                        : room.type === "suite"
                        ? "Suite"
                        : "Meeting Room"}
                    </div>
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-serif text-xl font-semibold text-secondary-900">
                        {room.name}
                      </h3>
                      <div className="flex items-center">
                        <span className="text-accent-500 font-semibold">
                          ${room.price}
                        </span>
                        <span className="text-secondary-500 text-sm ml-1">
                          {room.type === "meeting" ? "/day" : "/night"}
                        </span>
                      </div>
                    </div>
                    <p className="text-secondary-600 mb-4 flex-1">
                      {room.shortDescription}
                    </p>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {roomAmenities.map((a) => (
                        <span
                          key={a.id}
                          className="inline-flex items-center text-xs font-medium text-secondary-700 bg-secondary-100 px-2 py-1 rounded-md"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                    <Link
                      to={`/rooms/${room.id}`}
                      className="inline-flex items-center text-primary-600 font-medium hover:text-primary-700 transition-colors"
                    >
                      View Details
                      <ArrowRight size={16} className="ml-1" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-12 text-center">
            <Link to="/rooms" className="btn btn-primary">
              View All Accommodations
            </Link>
          </div>
        </div>
      </section>

      {/* Amenities Highlights */}
      <section className="py-20 bg-white">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <h2 className="font-serif text-3xl md:text-4xl font-bold text-secondary-900 mb-4">
              Signature Amenities
            </h2>
            <p className="text-secondary-600 text-lg">
              Every stay includes thoughtful touches designed around your comfort.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-lg border border-gray-100 bg-gray-50/50 text-center">
              <Wifi size={36} className="text-accent-500 mx-auto mb-4" />
              <h3 className="font-serif text-xl font-semibold text-secondary-900 mb-2">
                High-Speed WiFi
              </h3>
              <p className="text-secondary-600">
                Complimentary high-speed internet throughout the property.
              </p>
            </div>
            <div className="p-8 rounded-lg border border-gray-100 bg-gray-50/50 text-center">
              <Utensils size={36} className="text-accent-500 mx-auto mb-4" />
              <h3 className="font-serif text-xl font-semibold text-secondary-900 mb-2">
                Fine Dining
              </h3>
              <p className="text-secondary-600">
                Award-winning restaurants with world-class chefs and curated menus.
              </p>
            </div>
            <div className="p-8 rounded-lg border border-gray-100 bg-gray-50/50 text-center">
              <Sparkles size={36} className="text-accent-500 mx-auto mb-4" />
              <h3 className="font-serif text-xl font-semibold text-secondary-900 mb-2">
                Luxury Spa
              </h3>
              <p className="text-secondary-600">
                Rejuvenating treatments in our state-of-the-art wellness sanctuary.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guest Testimonials */}
      {reviews.length > 0 && (
        <section className="py-20 bg-secondary-900 text-white">
          <div className="container">
            <div className="max-w-2xl mx-auto text-center mb-12">
              <h2 className="font-serif text-3xl md:text-4xl font-bold mb-4">
                Guest Experiences
              </h2>
              <p className="text-secondary-300">
                Verified reviews from guests who stayed at LuxeStay.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-secondary-800/80 border border-secondary-700 rounded-lg p-6"
                >
                  <div className="flex items-center space-x-1 text-accent-400 mb-4">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} size={16} fill="currentColor" />
                    ))}
                  </div>
                  <p className="text-secondary-100 italic mb-4">"{rev.comment}"</p>
                  <div className="text-sm font-semibold text-white">
                    {rev.authorName}
                  </div>
                  {rev.roomName && (
                    <div className="text-xs text-secondary-400">{rev.roomName}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
