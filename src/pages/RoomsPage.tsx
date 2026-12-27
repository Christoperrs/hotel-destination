import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Star, Users, Maximize2, BedDouble } from "lucide-react";
import { Room } from "../types";
import { apiFetch } from "../lib/api";
import { getAmenityList } from "../data/amenities";

export function RoomsPage({ defaultType = "all" }: { defaultType?: string }) {
  const [searchParams] = useSearchParams();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState(defaultType);
  const [checkIn, setCheckIn] = useState(searchParams.get("checkIn") || "");
  const [checkOut, setCheckOut] = useState(searchParams.get("checkOut") || "");
  const [guests, setGuests] = useState(searchParams.get("guests") || "");

  useEffect(() => {
    setTypeFilter(defaultType);
  }, [defaultType]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (typeFilter !== "all") params.set("type", typeFilter);
    if (checkIn && checkOut) {
      params.set("checkIn", checkIn);
      params.set("checkOut", checkOut);
    }
    if (guests) params.set("guests", guests);

    apiFetch<Room[]>(`/api/rooms?${params.toString()}`)
      .then(setRooms)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [typeFilter, checkIn, checkOut, guests]);

  return (
    <div className="py-12 bg-gray-50 min-h-screen">
      <div className="container">
        <div className="mb-10">
          <h1 className="font-serif text-3xl md:text-4xl font-bold text-secondary-900 mb-3">
            {defaultType === "meeting"
              ? "Meeting & Event Spaces"
              : "Rooms & Luxury Suites"}
          </h1>
          <p className="text-secondary-600 text-lg">
            Browse real-time availability and reserve your ideal space.
          </p>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-4 mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-secondary-500 uppercase mb-1">
              Category
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input py-2"
            >
              <option value="all">All Spaces</option>
              <option value="bedroom">Bedrooms</option>
              <option value="suite">Luxury Suites</option>
              <option value="meeting">Meeting Rooms</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-secondary-500 uppercase mb-1">
              Check-in
            </label>
            <input
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="input py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-secondary-500 uppercase mb-1">
              Check-out
            </label>
            <input
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="input py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-secondary-500 uppercase mb-1">
              Min Guests
            </label>
            <input
              type="number"
              min="1"
              placeholder="Any"
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              className="input py-2"
            />
          </div>
        </div>

        {loading ? (
          <div className="text-center py-16 text-secondary-500">
            Loading accommodations...
          </div>
        ) : rooms.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-lg shadow-sm">
            <p className="text-secondary-600 text-lg">
              No rooms match your current filter criteria.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {rooms.map((room) => {
              const roomAmenities = getAmenityList(room.amenities.slice(0, 4));
              return (
                <div key={room.id} className="card flex flex-col">
                  <div className="relative h-60 overflow-hidden">
                    <img
                      src={room.images[0]}
                      alt={room.name}
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute top-4 left-4 text-xs font-semibold px-3 py-1 rounded-full ${
                        room.available
                          ? "bg-success-500 text-white"
                          : "bg-red-600 text-white"
                      }`}
                    >
                      {room.available ? "Available" : "Booked"}
                    </span>
                    <span className="absolute top-4 right-4 bg-accent-500 text-white text-xs font-medium px-3 py-1 rounded-full capitalize">
                      {room.type}
                    </span>
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                      <h2 className="font-serif text-xl font-semibold text-secondary-900">
                        {room.name}
                      </h2>
                      <div className="text-right">
                        <span className="text-accent-500 font-bold text-lg">
                          ${room.price}
                        </span>
                        <span className="text-secondary-500 text-xs">
                          {room.type === "meeting" ? "/day" : "/night"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-4 text-xs text-secondary-500 mb-3">
                      <span className="flex items-center">
                        <Users size={14} className="mr-1" /> Up to {room.capacity}
                      </span>
                      <span className="flex items-center">
                        <Maximize2 size={14} className="mr-1" /> {room.size} m²
                      </span>
                      {room.beds !== "N/A" && (
                        <span className="flex items-center">
                          <BedDouble size={14} className="mr-1" /> {room.beds}
                        </span>
                      )}
                    </div>

                    <p className="text-secondary-600 text-sm mb-4 flex-1">
                      {room.shortDescription}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {roomAmenities.map((a) => (
                        <span
                          key={a.id}
                          className="text-xs bg-secondary-100 text-secondary-700 px-2 py-1 rounded"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                      <span className="inline-flex items-center text-sm text-secondary-700 font-medium">
                        <Star
                          size={15}
                          className="text-accent-500 mr-1"
                          fill="currentColor"
                        />
                        {room.rating} ({room.reviewCount})
                      </span>
                      <Link
                        to={`/rooms/${room.id}`}
                        className="inline-flex items-center text-primary-600 font-medium text-sm hover:text-primary-700"
                      >
                        View Details <ArrowRight size={15} className="ml-1" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
