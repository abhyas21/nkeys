-- Database schema for NKeys Store
-- Connects custom profiles, products, categories, orders, payments, wishlist, and cart.

-- 1. Profiles Table
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'customer')) DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Categories Table
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Products Table
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES public.categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  discount_price NUMERIC(10, 2) CHECK (discount_price >= 0),
  sku TEXT,
  cost_price NUMERIC(10, 2) CHECK (cost_price >= 0),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  weight_grams NUMERIC(10, 2),
  length NUMERIC(10, 2),
  width NUMERIC(10, 2),
  height NUMERIC(10, 2),
  thickness NUMERIC(10, 2),
  material TEXT,
  specifications JSONB NOT NULL DEFAULT '{}'::jsonb,
  per_order_limit INTEGER CHECK (per_order_limit IS NULL OR per_order_limit > 0),
  stock_d INTEGER NOT NULL DEFAULT 0 CHECK (stock_d >= 0),
  stock_k INTEGER NOT NULL DEFAULT 0 CHECK (stock_k >= 0),
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Product Images Table
CREATE TABLE IF NOT EXISTS public.product_images (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.products ADD COLUMN IF NOT EXISTS stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0);
UPDATE public.products SET stock = COALESCE(stock_d, 0) + COALESCE(stock_k, 0) WHERE stock = 0 AND (COALESCE(stock_d, 0) + COALESCE(stock_k, 0)) > 0;
UPDATE public.products SET stock_d = stock WHERE stock_d = 0 AND stock_k = 0 AND stock > 0;

-- 5. Cart Table
CREATE TABLE IF NOT EXISTS public.cart (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

-- 6. Addresses Table
CREATE TABLE IF NOT EXISTS public.addresses (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  house_no TEXT,
  street TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL
);

-- 7. Orders Table
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  status TEXT NOT NULL DEFAULT 'PENDING PAYMENT',
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Pending',
  stock_released BOOLEAN NOT NULL DEFAULT FALSE,
  address_id TEXT REFERENCES public.addresses(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS user_email TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS alt_phone TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS district TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS city_village TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS street_1 TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS street_2 TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS house_number TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS subtotal NUMERIC(10, 2) DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS delivery_charge NUMERIC(10, 2) DEFAULT 60;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS stock_released BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status IN ('PENDING PAYMENT','PAID','PROCESSING','PACKED','SHIPPED','OUT FOR DELIVERY','DELIVERED','PAYMENT FAILED','CANCELLED','RETURN REQUESTED','RETURNED','REFUND INITIATED','REFUNDED'));

-- 8. Order Items Table
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES public.products(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0)
);

ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS product_name TEXT;
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT 'D' CHECK (pattern IN ('D', 'K'));
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.cart ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT 'D' CHECK (pattern IN ('D', 'K'));
ALTER TABLE public.cart DROP CONSTRAINT IF EXISTS cart_user_id_product_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS cart_user_product_pattern_key ON public.cart (user_id, product_id, pattern);

CREATE TABLE IF NOT EXISTS public.review_entries (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  comment TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, user_id, order_id)
);

-- 9. Payments Table
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  transaction_id TEXT,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  payment_gateway TEXT NOT NULL DEFAULT 'Razorpay',
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Wishlist Table
CREATE TABLE IF NOT EXISTS public.wishlist (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

-- 11. Profile Auto-Creation Trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, phone, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.email),
    NEW.email,
    NEW.phone,
    CASE 
      WHEN NEW.email IN ('abhyas2006@gmail.com', 'nkeys.coofficial@gmail.com') THEN 'admin'
      ELSE 'customer'
    END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 12. Helper function to check if is_admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 13. Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_entries ENABLE ROW LEVEL SECURITY;

-- 14. Policies

-- Profiles
DROP POLICY IF EXISTS "Public read profiles" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Users update profiles" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Admin full access profiles" ON public.profiles FOR ALL USING (public.is_admin());

-- Categories
CREATE POLICY "Public read categories" ON public.categories FOR SELECT USING (true);
CREATE POLICY "Admin write categories" ON public.categories FOR ALL USING (public.is_admin());

-- Products
CREATE POLICY "Public read products" ON public.products FOR SELECT USING (true);
CREATE POLICY "Admin write products" ON public.products FOR ALL USING (public.is_admin());

-- Product Images
CREATE POLICY "Public read product_images" ON public.product_images FOR SELECT USING (true);
CREATE POLICY "Admin write product_images" ON public.product_images FOR ALL USING (public.is_admin());

-- Product image storage policies. The bucket must already exist as nkeys-products.
DROP POLICY IF EXISTS "NKEYS product images public read" ON storage.objects;
DROP POLICY IF EXISTS "NKEYS product images admin insert" ON storage.objects;
DROP POLICY IF EXISTS "NKEYS product images admin update" ON storage.objects;
DROP POLICY IF EXISTS "NKEYS product images admin delete" ON storage.objects;
CREATE POLICY "NKEYS product images public read" ON storage.objects FOR SELECT USING (bucket_id = 'nkeys-products');
CREATE POLICY "NKEYS product images admin insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'nkeys-products' AND public.is_admin());
CREATE POLICY "NKEYS product images admin update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'nkeys-products' AND public.is_admin()) WITH CHECK (bucket_id = 'nkeys-products' AND public.is_admin());
CREATE POLICY "NKEYS product images admin delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'nkeys-products' AND public.is_admin());

-- Cart
CREATE POLICY "Users read cart" ON public.cart FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users write cart" ON public.cart FOR ALL USING (auth.uid() = user_id OR public.is_admin());

-- Addresses
CREATE POLICY "Users read addresses" ON public.addresses FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users write addresses" ON public.addresses FOR ALL USING (auth.uid() = user_id OR public.is_admin());

-- Orders
CREATE POLICY "Users read orders" ON public.orders FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
DROP POLICY IF EXISTS "Users write orders" ON public.orders;
CREATE POLICY "Admin write orders" ON public.orders FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Order Items
CREATE POLICY "Users read order_items" ON public.order_items FOR SELECT USING (EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND (user_id = auth.uid() OR public.is_admin())));
DROP POLICY IF EXISTS "Users write order_items" ON public.order_items;
CREATE POLICY "Admin write order_items" ON public.order_items FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Payments
CREATE POLICY "Users read payments" ON public.payments FOR SELECT USING (EXISTS (SELECT 1 FROM public.orders WHERE id = order_id AND (user_id = auth.uid() OR public.is_admin())));
DROP POLICY IF EXISTS "Users write payments" ON public.payments;
CREATE POLICY "Admin write payments" ON public.payments FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Wishlist
CREATE POLICY "Users read wishlist" ON public.wishlist FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Users write wishlist" ON public.wishlist FOR ALL USING (auth.uid() = user_id OR public.is_admin());
CREATE POLICY "Public read reviews" ON public.review_entries FOR SELECT USING (true);
CREATE POLICY "Verified users write reviews" ON public.review_entries FOR INSERT WITH CHECK (
  auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
    WHERE oi.order_id = review_entries.order_id AND oi.product_id = review_entries.product_id
      AND o.user_id = auth.uid() AND o.payment_status = 'Paid'
  )
);

CREATE OR REPLACE FUNCTION public.create_order_with_stock(order_payload JSONB, items_payload JSONB)
RETURNS public.orders LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  item JSONB;
  product_row public.products;
  order_row public.orders;
  requested_qty INTEGER;
  product_name TEXT;
  unit_price NUMERIC(10,2);
  selected_pattern TEXT;
  calculated_subtotal NUMERIC(10,2) := 0;
  delivery NUMERIC(10,2) := 60;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(items_payload) LOOP
    requested_qty := (item->>'quantity')::INTEGER;
    selected_pattern := UPPER(COALESCE(item->>'pattern', 'D'));
    IF requested_qty IS NULL OR requested_qty <= 0 THEN RAISE EXCEPTION 'Invalid quantity for product %', item->>'product_id'; END IF;
    IF selected_pattern NOT IN ('D', 'K') THEN RAISE EXCEPTION 'Invalid pattern for product %', item->>'product_id'; END IF;
    SELECT * INTO product_row FROM public.products WHERE id = item->>'product_id' AND is_active = true FOR UPDATE;
    IF NOT FOUND OR (CASE WHEN selected_pattern = 'D' THEN product_row.stock_d ELSE product_row.stock_k END) < requested_qty THEN RAISE EXCEPTION 'Insufficient % pattern stock for product %', selected_pattern, item->>'product_id'; END IF;
    calculated_subtotal := calculated_subtotal + (COALESCE(product_row.discount_price, product_row.price) * requested_qty);
    IF selected_pattern = 'D' THEN
      UPDATE public.products SET stock_d = stock_d - requested_qty, stock = (stock_d - requested_qty) + stock_k, updated_at = NOW() WHERE id = product_row.id;
    ELSE
      UPDATE public.products SET stock_k = stock_k - requested_qty, stock = stock_d + (stock_k - requested_qty), updated_at = NOW() WHERE id = product_row.id;
    END IF;
  END LOOP;
  INSERT INTO public.orders (id, user_id, user_email, full_name, phone, alt_phone, state, district, city_village, postal_code, street_1, street_2, house_number, subtotal, delivery_charge, total_amount, status, payment_method, payment_status)
  VALUES ((order_payload->>'id')::uuid, auth.uid(), (SELECT email FROM auth.users WHERE id = auth.uid()), order_payload->>'full_name', order_payload->>'phone', order_payload->>'alt_phone', order_payload->>'state', order_payload->>'district', order_payload->>'city_village', order_payload->>'postal_code', order_payload->>'street_1', order_payload->>'street_2', order_payload->>'house_number', calculated_subtotal, delivery, calculated_subtotal + delivery, 'PENDING PAYMENT', order_payload->>'payment_method', 'Pending') RETURNING * INTO order_row;
  FOR item IN SELECT * FROM jsonb_array_elements(items_payload) LOOP
    SELECT name, COALESCE(discount_price, price) INTO product_name, unit_price FROM public.products WHERE id = item->>'product_id';
    INSERT INTO public.order_items (id, order_id, product_id, product_name, quantity, price, pattern) VALUES ((item->>'id')::uuid, order_row.id, item->>'product_id', product_name, (item->>'quantity')::INTEGER, unit_price, UPPER(COALESCE(item->>'pattern', 'D')));
  END LOOP;
  RETURN order_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_order_stock(target_order_id UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  order_row public.orders;
  item_row RECORD;
BEGIN
  SELECT * INTO order_row FROM public.orders WHERE id = target_order_id FOR UPDATE;
  IF NOT FOUND OR order_row.stock_released THEN RETURN FALSE; END IF;
  IF order_row.user_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Not authorized to release this order stock';
  END IF;
  FOR item_row IN SELECT product_id, quantity, pattern FROM public.order_items WHERE order_id = target_order_id LOOP
    IF UPPER(COALESCE(item_row.pattern, 'D')) = 'K' THEN
      UPDATE public.products SET stock_k = stock_k + item_row.quantity, stock = stock_d + stock_k + item_row.quantity, updated_at = NOW() WHERE id = item_row.product_id;
    ELSE
      UPDATE public.products SET stock_d = stock_d + item_row.quantity, stock = stock_d + item_row.quantity + stock_k, updated_at = NOW() WHERE id = item_row.product_id;
    END IF;
  END LOOP;
  UPDATE public.orders SET stock_released = TRUE, updated_at = NOW() WHERE id = target_order_id;
  RETURN TRUE;
END;
$$;
-- 15. Seed Categories
INSERT INTO public.categories (id, name, image_url)
VALUES
  ('cat-stickers', 'Custom Stickers', 'https://images.unsplash.com/photo-1572375995501-4b0894dbe7d7?w=500'),
  ('cat-holo', 'Holographic Stickers', 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500'),
  ('cat-keychains', 'Classic Keychains', 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=500'),
  ('cat-photo', 'Photo Keychains', 'https://images.unsplash.com/photo-1629198688000-71f23e745b6e?w=500')
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  image_url = EXCLUDED.image_url;
