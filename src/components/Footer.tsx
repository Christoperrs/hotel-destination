import { Link } from "react-router-dom";
import { Mail, Phone, MapPin } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-secondary-900 text-secondary-300">
      <div className="container py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div>
          <span className="font-serif text-2xl font-bold text-white">
            Luxe<span className="text-accent-500">Stay</span>
          </span>
          <p className="mt-4 text-sm text-secondary-300 leading-relaxed">
            Experience timeless elegance, refined comfort, and personalized hospitality in the heart of the city.
          </p>
        </div>

        <div>
          <h4 className="font-serif text-lg font-semibold text-white mb-4">
            Accommodations
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/rooms" className="hover:text-white transition-colors">
                Rooms & Suites
              </Link>
            </li>
            <li>
              <Link to="/meeting-rooms" className="hover:text-white transition-colors">
                Meeting & Event Spaces
              </Link>
            </li>
            <li>
              <Link to="/amenities" className="hover:text-white transition-colors">
                Hotel Amenities
              </Link>
            </li>
            <li>
              <Link to="/special-offers" className="hover:text-white transition-colors">
                Special Offers
              </Link>
            </li>
            <li>
              <Link to="/dining" className="hover:text-white transition-colors">
                Fine Dining
              </Link>
            </li>
            <li>
              <Link to="/gallery" className="hover:text-white transition-colors">
                Photo Gallery
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-lg font-semibold text-white mb-4">
            Guest Services
          </h4>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/track-booking" className="hover:text-white transition-colors">
                Track Reservation
              </Link>
            </li>
            <li>
              <Link to="/account/bookings" className="hover:text-white transition-colors">
                My Reservations
              </Link>
            </li>
            <li>
              <Link to="/faq" className="hover:text-white transition-colors">
                FAQ
              </Link>
            </li>
            <li>
              <Link to="/cancellation-policy" className="hover:text-white transition-colors">
                Cancellation Policy
              </Link>
            </li>
            <li>
              <Link to="/privacy-policy" className="hover:text-white transition-colors">
                Privacy & Terms
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-serif text-lg font-semibold text-white mb-4">
            Contact Us
          </h4>
          <ul className="space-y-3 text-sm">
            <li className="flex items-start space-x-2">
              <MapPin size={16} className="mt-0.5 text-accent-500 shrink-0" />
              <span>1234 Luxury Avenue, Prestige District, New York, NY 10001</span>
            </li>
            <li className="flex items-center space-x-2">
              <Phone size={16} className="text-accent-500 shrink-0" />
              <span>+1 (212) 555-1234</span>
            </li>
            <li className="flex items-center space-x-2">
              <Mail size={16} className="text-accent-500 shrink-0" />
              <span>info@luxestay.com</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-secondary-800 py-6 text-center text-xs text-secondary-400">
        © {new Date().getFullYear()} LuxeStay Hotel & Resorts. All rights reserved.
      </div>
    </footer>
  );
}
