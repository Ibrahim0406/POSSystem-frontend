export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone?: string | null;
}

export interface UserProfileUpdate {
  fullName: string;
  phone: string;
}

export interface StoreProfileContact {
  address?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface StoreProfile {
  id: number;
  brand: string;
  description?: string | null;
  storeType?: string | null;
  contact?: StoreProfileContact | null;
}

export interface StoreProfileUpdate {
  brand: string;
  description: string;
  storeType: string;
  contact: {
    address: string;
    phone: string;
    email: string;
  };
}
