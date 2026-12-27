import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Star, Users, Maximize2, BedDouble, CheckCircle2, ArrowLeft } from "lucide-react";
import { Room, Review } from "../types";
import { apiFetch } from "../lib/api";
import { getAmenityList } from "../data/amenities";
import { useAuth } from "../context/AuthContext";

export function RoomDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [room, setRoom] = useState<(Room & { reviews?: Review[] }) | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);

  const [authorName, setAuthorName] = useState(
    user ? `${user.firstName} ${user.lastName}` : ""
  );
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState("");

  const loadRoom = () => {
    setLoading(true);
    apiFetch<Room & { reviews?: Review[] }>(`/api/rooms/${id}`)
      .then((data) => setRoom(data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRoom();
  }, [id]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room) return;
    setSubmittingReview(true);
    setReviewMsg("");
    try {
      await apiFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          roomId: room.id,
          authorName,
          rating,
          comment,
        }),
      });
      setComment("");
      setReviewMsg("Thank you! Your review has been published.");
      loadRoom();
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : "Failed to submit review");
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) {
    return <div className="container py-20 text-center">Loading room details...</div>;
  }

  if (!room) {
    return (
      <div className="container py-20 text-center">
        <h2 className="font-serif text-2xl font-bold mb-4">Room not found</h2>
        <Link to="/rooms" className="btn btn-primary">
          Back to Rooms
        </Link>
      </div>
    );
  }

  const amenities = getAmenityList(room.amenities);

  return (
    <div className="py-12 bg-gray-50 min-h-screen">
      <div className="container">
        <Link
          to="/rooms"
          className="inline-flex items-center text-sm font-medium text-secondary-600 hover:text-primary-600 mb-6"
        >
          <ArrowLeft size={16} className="mr-1.5" /> Back to Accommodations
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-lg overflow-hidden shadow-elegant">
              <img
                src={room.images[activeImage] || room.images[0]}
                alt={room.name}
                className="w-full h-96 object-cover"
              />
              {room.images.length > 1 && (
                <div className="p-4 flex gap-3 overflow-x-auto">
                  {room.images.map((img, idx) => (
                    <button
                      key={idx}
                      onClick={() => setActiveImage(idx)}
                      className={`h-20 w-28 rounded overflow-hidden border-2 shrink-0 ${
                        activeImage === idx
                          ? "border-primary-600"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-lg p-8 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <h1 className="font-serif text-3xl font-bold text-secondary-900">
                  {room.name}
                </h1>
                <div className="flex items-center space-x-1 text-accent-500 font-semibold">
                  <Star size={18} fill="currentColor" />
                  <span>{room.rating}</span>
                  <span className="text-secondary-500 font-normal text-sm">
                    ({room.reviewCount} reviews)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-sm text-secondary-600 pb-6 mb-6 border-b border-gray-100">
                <span className="flex items-center">
                  <Users size={16} className="mr-2 text-primary-600" />
                  Capacity: {room.capacity} Guests
                </span>
                <span className="flex items-center">
                  <Maximize2 size={16} className="mr-2 text-primary-600" />
                  Size: {room.size} m²
                </span>
                <span className="flex items-center">
                  <BedDouble size={16} className="mr-2 text-primary-600" />
                  Beds: {room.beds}
                </span>
              </div>

              <h2 className="font-serif text-xl font-semibold mb-3">Description</h2>
              <p className="text-secondary-600 leading-relaxed mb-8">
                {room.description}
              </p>

              <h2 className="font-serif text-xl font-semibold mb-4">Amenities</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {amenities.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start space-x-2 p-3 rounded bg-gray-50"
                  >
                    <CheckCircle2
                      size={18}
                      className="text-accent-500 mt-0.5 shrink-0"
                    />
                    <div>
                      <div className="font-medium text-sm text-secondary-900">
                        {a.name}
                      </div>
                      <div className="text-xs text-secondary-500">
                        {a.description}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reviews Section */}
            <div className="bg-white rounded-lg p-8 shadow-sm">
              <h2 className="font-serif text-2xl font-semibold mb-6">
                Guest Reviews
              </h2>
              {room.reviews && room.reviews.length > 0 ? (
                <div className="space-y-4 mb-8">
                  {room.reviews.map((rev) => (
                    <div key={rev.id} className="border-b border-gray-100 pb-4">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-secondary-900">
                          {rev.authorName}
                        </span>
                        <div className="flex text-accent-500">
                          {Array.from({ length: rev.rating }).map((_, i) => (
                            <Star key={i} size={14} fill="currentColor" />
                          ))}
                        </div>
                      </div>
                      <p className="text-secondary-600 text-sm">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-secondary-500 text-sm mb-8">
                  No written reviews yet. Be the first to share your experience!
                </p>
              )}

              <form onSubmit={handleReviewSubmit} className="space-y-4 border-t pt-6">
                <h3 className="font-serif text-lg font-semibold">Write a Review</h3>
                {reviewMsg && (
                  <div className="p-3 rounded bg-primary-50 text-primary-700 text-sm">
                    {reviewMsg}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Your Name"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    className="input"
                  />
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="input"
                  >
                    <option value={5}>5 Stars - Exceptional</option>
                    <option value={4}>4 Stars - Very Good</option>
                    <option value={3}>3 Stars - Good</option>
                    <option value={2}>2 Stars - Fair</option>
                    <option value={1}>1 Star - Poor</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={3}
                  placeholder="Share your experience..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="input"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="btn btn-primary"
                >
                  {submittingReview ? "Submitting..." : "Submit Review"}
                </button>
              </form>
            </div>
          </div>

          {/* Sidebar Booking Box */}
          <div>
            <div className="bg-white rounded-lg p-6 shadow-elegant sticky top-28">
              <div className="flex items-baseline justify-between mb-4 pb-4 border-b border-gray-100">
                <div>
                  <span className="text-3xl font-bold text-secondary-900">
                    ${room.price}
                  </span>
                  <span className="text-secondary-500 text-sm">
                    {room.type === "meeting" ? " / day" : " / night"}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                    room.available
                      ? "bg-success-100 text-success-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {room.available ? "Available" : "Unavailable"}
                </span>
              </div>

              <div className="space-y-2 text-sm text-secondary-600 mb-6">
                <div className="flex justify-between">
                  <span>Weekend Rate Multiplier:</span>
                  <span className="font-medium">{room.weekendPriceMultiplier}x</span>
                </div>
                <div className="flex justify-between">
                  <span>Holiday Rate Multiplier:</span>
                  <span className="font-medium">{room.holidayPriceMultiplier}x</span>
                </div>
                <div className="flex justify-between">
                  <span>Taxes & Fees:</span>
                  <span className="font-medium">12%</span>
                </div>
              </div>

              <Link
                to={`/booking?roomId=${room.id}`}
                className="btn btn-accent w-full text-center"
              >
                Reserve This Space
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
