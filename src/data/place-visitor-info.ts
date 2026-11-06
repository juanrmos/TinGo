// Reference visitor facts, not live ticket or room quotes.
// Photo provenance: features/FEAT-009-places/records/place-modal-review.md and features/FEAT-009-places/records/hotel-content-review.md.
import { hotelVisitorInfo, type HotelVisitorInfo } from './hotel-visitor-info.ts';

interface AttractionVisitorInfo {
  readonly kind?: 'attraction';
  readonly image: string;
  readonly width: number;
  readonly height: number;
  readonly imageAlt: { readonly es: string; readonly en: string };
  readonly credit: string;
  readonly imageSource: string;
  readonly license?: string;
  readonly hours: string;
  readonly entry: { readonly es: string; readonly en: string };
  readonly access: { readonly es: string; readonly en: string };
}

export const visitorInfo: Readonly<Record<string, AttractionVisitorInfo | HotelVisitorInfo>> = {
  ...hotelVisitorInfo,
  'sample-01': {
    image: '/images/places/cueva-lechuzas.jpg', width: 1280, height: 960,
    imageAlt: { es: 'Pasarelas y formaciones rocosas dentro de la Cueva de las Lechuzas.', en: 'Walkways and rock formations inside Cueva de las Lechuzas.' },
    credit: 'Iselakatharine · CC BY-SA 4.0',
    imageSource: 'https://commons.wikimedia.org/wiki/File:Cueva_de_las_Lechuzas.jpg',
    license: 'https://creativecommons.org/licenses/by-sa/4.0/',
    hours: '08:00–17:30',
    entry: { es: 'Adultos: S/5 locales · S/11 nacionales · S/30 extranjeros.', en: 'Adults: S/5 local residents · S/11 Peruvian visitors · S/30 international visitors.' },
    access: { es: 'Desde Tingo María, unos 7 km por carretera hacia el sector de la cueva. Desde el control del parque, continúa a pie unos 530 m.', en: 'From Tingo María, travel about 7 km by road to the cave sector. From the park checkpoint, continue on foot for about 530 m.' }
  },
  'sample-02': {
    image: '/images/places/gloriapata.jpg', width: 780, height: 521,
    imageAlt: { es: 'Catarata Gloriapata entre rocas y vegetación de selva.', en: 'Gloriapata Waterfall among rocks and jungle vegetation.' },
    credit: 'Civitatis · Gloriapata', imageSource: 'https://www.civitatis.com/es/tingo-maria/excursion-gloriapata/',
    hours: '08:00–15:00',
    entry: { es: 'Adultos: S/6 locales · S/12 nacionales · S/30 extranjeros. Niños: S/3 locales · S/6 nacionales.', en: 'Adults: S/6 local residents · S/12 Peruvian visitors · S/30 international visitors. Children: S/3 local residents · S/6 Peruvian visitors.' },
    access: { es: 'Desde Tingo María, unos 14 km en vehículo hasta el sector Tres de Mayo. Continúa por el sendero unos 1,8 km; reserva aproximadamente 45 minutos para la caminata.', en: 'From Tingo María, travel about 14 km by vehicle to the Tres de Mayo sector. Follow the trail for about 1.8 km; allow roughly 45 minutes for the walk.' }
  },
  'sample-03': {
    image: '/images/places/honolulu.jpg', width: 780, height: 521,
    imageAlt: { es: 'Visitantes junto a la catarata Honolulu y sus pasarelas entre el bosque.', en: 'Visitors beside Honolulu Waterfall and its walkways in the forest.' },
    credit: 'Civitatis · Honolulo', imageSource: 'https://www.civitatis.com/es/tingo-maria/excursion-catarata-honolulo/',
    hours: '08:00–16:30',
    entry: { es: 'Entrada general: S/5.', en: 'General admission: S/5.' },
    access: { es: 'Llega al caserío San Miguel de Honolulo y continúa a pie unos 1,2 km, aproximadamente 20 minutos. Confirma con la administración el estado del sendero antes de ir.', en: 'Travel to San Miguel de Honolulo village, then walk about 1.2 km, roughly 20 minutes. Confirm trail conditions with the administration before visiting.' }
  }
};
