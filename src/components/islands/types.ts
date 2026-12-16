export interface Pkg { slug: string; number: string; name: string; pricePerHead: number; minGuests: number; items: string[]; highlights: string[]; summary: string; image: string; menuCard?: string; featured: boolean }
export interface DishItem { slug: string; name: string; description: string; category: string; image: string; pricePerPerson?: number | null }
export interface Cat { slug: string; name: string }
export interface Contact { name: string; phone: string; whatsapp: string }
