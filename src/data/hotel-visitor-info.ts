type Localized = Readonly<{ es: string; en: string }>;

export interface HotelRoom {
  readonly name: Localized;
  readonly guests?: number;
  readonly fromPEN?: number;
  readonly features: Localized;
}

export interface HotelVisitorInfo {
  readonly kind: 'hotel';
  readonly image: string;
  readonly width: number;
  readonly height: number;
  readonly imageAlt: Localized;
  readonly credit: string;
  readonly imageSource: string;
  readonly license?: string;
  readonly access: Localized;
  readonly address: string;
  readonly bookingUrl: string;
  readonly phone: string;
  readonly services: readonly Localized[];
  readonly stayNote: Localized;
  readonly rooms: readonly HotelRoom[];
}

const included: Localized = {
  es: 'Aire acondicionado portátil, baño privado, desayuno y cochera.',
  en: 'Portable air conditioning, private bathroom, breakfast and parking.'
};
const balcony: Localized = {
  es: 'Aire acondicionado, baño privado y balcón. Consulta los servicios incluidos.',
  en: 'Air conditioning, private bathroom and balcony. Ask which services are included.'
};

// Official-site snapshots, not a live booking feed. See docs/hotel-content-review.md.
export const hotelVisitorInfo: Readonly<Record<string, HotelVisitorInfo>> = {
  'hotel-shushupe': {
    kind: 'hotel', image: '/images/places/shushupe.jpg', width: 800, height: 600,
    imageAlt: { es: 'Piscina en la terraza del Shushupe Hotel en Tingo María.', en: 'Pool on the terrace at Shushupe Hotel in Tingo María.' },
    credit: 'Shushupe Hotel', imageSource: 'https://shushupehotel.pe/la-terraza/',
    address: 'Av. Alameda Perú 362, Tingo María',
    access: { es: 'En la zona céntrica, cerca de la plaza de Armas. Indica al conductor el nombre del hotel y la dirección.', en: 'In the town centre, near the main square. Give your driver the hotel name and address.' },
    bookingUrl: 'https://shushupehotel.pe/booking/', phone: '+51987604849',
    services: [
      { es: 'Piscina y terraza panorámica', en: 'Pool and panoramic terrace' },
      { es: 'Desayuno buffet', en: 'Buffet breakfast' },
      { es: 'Restobar y karaoke', en: 'Restobar and karaoke' },
      { es: 'Wi-Fi, TV, frigobar y caja de seguridad', en: 'Wi-Fi, TV, minibar and safe' }
    ],
    stayNote: { es: 'Confirma la tarifa, los servicios incluidos, el horario de entrada y salida y las condiciones de cancelación antes de reservar. Aire acondicionado publicado para Shushupe Confort.', en: 'Confirm the rate, inclusions, check-in and check-out times and cancellation terms before booking. Air conditioning is advertised for Shushupe Confort.' },
    rooms: [
      { name: { es: 'Individual', en: 'Single' }, features: { es: '10,5 m² · cama de dos plazas.', en: '10.5 m² · double bed.' } },
      { name: { es: 'Matrimonial', en: 'Double' }, features: { es: 'Consulta equipamiento y capacidad.', en: 'Ask about amenities and capacity.' } },
      { name: { es: 'Doble', en: 'Twin' }, features: { es: 'Consulta distribución y capacidad.', en: 'Ask about bed arrangement and capacity.' } },
      { name: { es: 'Shushupe Confort', en: 'Shushupe Confort' }, features: { es: '25 m² · aire acondicionado y escritorio.', en: '25 m² · air conditioning and desk.' } }
    ]
  },
  'hotel-villa-rosa': {
    kind: 'hotel', image: '/images/places/villa-rosa.webp', width: 1440, height: 1080,
    imageAlt: { es: 'Habitación matrimonial del Grand Hotel Villa Rosa.', en: 'Double room at Grand Hotel Villa Rosa.' },
    credit: 'Grand Hotel Villa Rosa', imageSource: 'https://www.grandhotelvillarosa.com/habitaciones',
    address: 'Av. Pimentel 223–227, Tingo María',
    access: { es: 'En la avenida Pimentel. Confirma con recepción el punto de ingreso antes de llegar.', en: 'On Avenida Pimentel. Confirm the entrance with reception before arriving.' },
    bookingUrl: 'https://www.grandhotelvillarosa.com/habitaciones', phone: '+51941656297',
    services: [
      { es: 'Wi-Fi y TV por cable', en: 'Wi-Fi and cable TV' },
      { es: 'Baño privado y aire acondicionado según habitación', en: 'Private bathroom and air conditioning depending on the room' },
      { es: 'Desayuno y cochera en las habitaciones indicadas', en: 'Breakfast and parking in the indicated rooms' },
      { es: 'Recepción las 24 horas', en: '24-hour reception' },
      { es: 'Facturas y tarifas corporativas por consulta', en: 'Invoices and corporate rates on request' }
    ],
    stayNote: { es: 'Tarifas publicadas consultadas el 19/10/2026 para una noche. El precio final depende de fechas, ocupación y disponibilidad. Confirma impuestos, inclusiones, entrada, salida y cancelación con el hotel.', en: 'Published rates checked on 19 October 2026 for one night. Final prices depend on dates, occupancy and availability. Confirm taxes, inclusions, check-in, check-out and cancellation with the hotel.' },
    rooms: [
      { name: { es: 'Individual interna', en: 'Interior single' }, guests: 1, fromPEN: 120, features: included },
      { name: { es: 'Matrimonial estándar', en: 'Standard double' }, guests: 2, fromPEN: 140, features: included },
      { name: { es: 'Junior suite interna', en: 'Interior junior suite' }, guests: 2, fromPEN: 160, features: included },
      { name: { es: 'Doble mixta familiar interna', en: 'Interior mixed family room' }, guests: 3, fromPEN: 170, features: included },
      { name: { es: 'Junior suite Delux con balcón', en: 'Delux junior suite with balcony' }, guests: 2, fromPEN: 180, features: balcony },
      { name: { es: 'Doble familiar interna', en: 'Interior family room' }, guests: 4, fromPEN: 200, features: included },
      { name: { es: 'Doble familiar panorámica', en: 'Panoramic family room' }, guests: 4, fromPEN: 240, features: { es: 'Aire acondicionado, baño privado, balcón y cochera.', en: 'Air conditioning, private bathroom, balcony and parking.' } },
      { name: { es: 'Suite presidencial panorámica', en: 'Panoramic presidential suite' }, guests: 2, fromPEN: 250, features: { es: 'Aire acondicionado, baño privado, balcón y cochera.', en: 'Air conditioning, private bathroom, balcony and parking.' } }
    ]
  }
};
