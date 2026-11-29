import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "../services/supabase";
import { getProducts, getProductImages, getProductReviews, createProductReview, getOrders, toggleWishlist, getWishlist, getProductImageUrl, subscribeToProductChanges } from "../services/database";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useToast } from "../context/ToastContext";
import { Heart, ShoppingBag, ArrowLeft, Tag, Truck, ShieldCheck, Star, MessageSquare } from "lucide-react";

export default function ProductDetail() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const { addItem } = useCart();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const handleBuyNow = () => {
    addItem(product, quantity, selectedPattern);
    navigate("/checkout");
  };
  
  const [product, setProduct] = useState(null);
  const [images, setImages] = useState([]);
  const [activeImage, setActiveImage] = useState("");
  const [isWish, setIsWish] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedPattern, setSelectedPattern] = useState("D");
  const [loading, setLoading] = useState(true);

  // Tab State
  const [activeTab, setActiveTab] = useState("description");

  // Local Review State
  const [localReviews, setLocalReviews] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [newRating, setNewRating] = useState(5);

  useEffect(() => {
    async function loadProductData() {
      try {
        setLoading(true);
        let found = null;
        const searchId = String(id || "").trim();

        // 1. Try direct Supabase query using id, slug, or name
        try {
          const { data, error } = await supabase
            .from("products")
            .select("*, categories(*), product_images(*)")
            .eq("is_active", true)
            .or(`id.eq.${searchId},slug.eq.${searchId},name.ilike.${searchId}`);

          if (!error && data && data.length > 0) {
            found = data[0];
          }
        } catch (e) {
          console.warn("Supabase ProductDetail query notice:", e);
        }

        // 2. Fallback to getProducts() or local state
        if (!found) {
          const prodData = await getProducts();
          found = prodData.find(
            (p) =>
              String(p.id) === searchId ||
              p.slug === searchId ||
              p.name?.toLowerCase() === searchId.toLowerCase() ||
              p.slug?.toLowerCase() === searchId.toLowerCase()
          );
        }

        if (found) {
          setProduct(found);
          try {
            const reviews = await getProductReviews(found.id);
            setLocalReviews(reviews.map((review) => ({ ...review, user: review.author_name || "Verified customer", date: review.created_at?.slice(0, 10) })));
          } catch {
            setLocalReviews([]);
          }
          setActiveImage(found.image_url || found.image || "/hero-keychain.svg");
          try {
            const gallery = await getProductImages(found.id);
            setImages(gallery || []);
          } catch {
            setImages([]);
          }

          if (user) {
            const wish = await getWishlist(user.id);
            setIsWish(wish.some((w) => String(w.product_id) === String(found.id)));
          }
        } else {
          setProduct(null);
          setImages([]);
          setActiveImage("");
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadProductData();
    const unsubscribe = subscribeToProductChanges(loadProductData);
    return unsubscribe;
  }, [id, user]);

  const handleWishlist = async () => {
    if (!user) {
      addToast("Please login to wishlist products", "error");
      return;
    }
    const wishId = `wish-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const res = await toggleWishlist({ id: wishId, user_id: user.id, product_id: product.id });
    setIsWish(res.added);
    addToast(res.added ? "Added to wishlist!" : "Removed from wishlist");
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) {
      addToast("Review comment cannot be empty", "error");
      return;
    }
    if (!user) {
      addToast("Please sign in to submit a review", "error");
      return;
    }
    const orders = await getOrders(user);
    const purchasedOrder = orders.find((order) => order.payment_status === "Paid" && (order.order_items || []).some((item) => String(item.product_id) === String(product.id)));
    if (!purchasedOrder) {
      addToast("Only verified purchasers can review this product.", "error");
      return;
    }
    try {
      await createProductReview({ id: `review-${Date.now()}`, product_id: product.id, user_id: user.id, order_id: purchasedOrder.id, rating: newRating, comment: newComment.trim(), title: "" });
      setNewComment("");
      addToast("Review submitted for moderation.");
    } catch (error) {
      addToast(error.message || "Review could not be submitted.", "error");
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1800px] w-full mx-auto p-4 space-y-12 animate-pulse">
        <div className="h-6 w-32 bg-stone-200 dark:bg-stone-900 rounded" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="aspect-square bg-stone-200 dark:bg-stone-900 rounded-3xl lg:col-span-5" />
          <div className="space-y-4">
            <div className="h-8 w-64 bg-stone-200 dark:bg-stone-900 rounded" />
            <div className="h-4 w-32 bg-stone-200 dark:bg-stone-900 rounded" />
            <div className="h-24 w-full bg-stone-200 dark:bg-stone-900 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="text-center py-16">
        <h2 className="text-xl font-bold">Product not found.</h2>
        <Link to="/products" className="text-stone-500 hover:text-stone-950 mt-2 inline-block underline">Back to Catalog</Link>
      </div>
    );
  }

  const availableStock = Number(product.stock ?? product.inventory ?? ((product.stock_d || 0) + (product.stock_k || 0)));
  const patternStock = selectedPattern === "K" ? Number(product.stock_k || 0) : Number(product.stock_d || 0);
  const maxQuantity = product.per_order_limit ? Math.min(patternStock, product.per_order_limit) : patternStock;
  const isOutOfStock = patternStock <= 0 || product.is_active === false;

  return (
    <div className="space-y-8 animate-fade-in max-w-[1800px] w-full mx-auto">
      <div className="flex items-center gap-2">
        <Link to="/products" className="text-stone-500 hover:text-stone-700 flex items-center gap-1 text-sm font-semibold">
          <ArrowLeft size={16} />
          <span>Back to shop</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 xl:gap-16">
        {/* Images Gallery with Hover Zoom */}
        <div className="space-y-4 lg:col-span-6 xl:col-span-5">
          <div className="relative aspect-square bg-stone-100 dark:bg-stone-850 rounded-3xl overflow-hidden border border-stone-200 dark:border-stone-800 group">
            <img
              src={getProductImageUrl(activeImage)}
              alt={product.name}
              className="w-full h-full object-contain p-4 transition-transform duration-300 ease-out group-hover:scale-105"
            />
          </div>
          {/* Thumbnail Gallery Row (Up to 5 thumbnails) */}
          {(() => {
            const galleryList = Array.from(
              new Set(
                [
                  product?.image_url,
                  product?.image,
                  ...(Array.isArray(product?.images) ? product.images : []),
                  ...(Array.isArray(product?.gallery) ? product.gallery : []),
                  ...(images || []).map((img) => (typeof img === "string" ? img : img.image_url))
                ].filter(Boolean)
              )
            ).slice(0, 5);

            if (galleryList.length <= 1) return null;

            return (
              <div className="flex gap-3 overflow-x-auto pb-2">
                {galleryList.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    onClick={() => setActiveImage(imgUrl)}
                    className={`w-16 h-16 rounded-2xl overflow-hidden border-2 transition-all shrink-0 ${
                      activeImage === imgUrl
                        ? "border-[#B08D57] scale-105 shadow-md"
                        : "border-stone-200 dark:border-stone-800 opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={getProductImageUrl(imgUrl)} alt="" className="w-full h-full object-contain p-1" />
                  </button>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Product Configs / Buy Path */}
        <div className="flex flex-col justify-between space-y-6 lg:col-span-6 xl:col-span-7">
          <div className="space-y-4">
            <span className="text-xs text-stone-500 font-bold uppercase tracking-wider flex items-center gap-1">
              <Tag size={12} /> {product.categories?.name || "General"}
            </span>
            <h1 className="text-2xl md:text-3xl font-extrabold text-stone-900 dark:text-stone-50">{product.name}</h1>
            
            <div className="flex items-baseline gap-3">
              <span className="text-2xl font-bold">
                ₹{product.discount_price || product.price}
              </span>
              {product.discount_price && (
                <span className="text-sm text-stone-400 line-through">₹{product.price}</span>
              )}
            </div>

            <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400">{product.description}</p>
            
          </div>

          {/* Pricing Summary / Actions */}
          <div className="space-y-4 border-t border-stone-200 dark:border-stone-800 pt-6">

            <div className="space-y-2">
              <span className="text-sm font-semibold text-stone-600 dark:text-stone-400">Select Pattern</span>
              <div className="flex gap-2">
                {[['D', Number(product.stock_d || 0)], ['K', Number(product.stock_k || 0)]].map(([pattern, stock]) => (
                  <button key={pattern} type="button" onClick={() => { setSelectedPattern(pattern); setQuantity(1); }} disabled={stock <= 0} className={`rounded-full border px-4 py-2 text-xs font-bold ${selectedPattern === pattern ? "border-[#B08D57] bg-[#B08D57]/10" : "border-stone-200"} disabled:opacity-40`}>Pattern {pattern} ({stock})</button>
                ))}
              </div>
            </div>

            {!isOutOfStock && (
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-stone-600 dark:text-stone-400">Quantity</span>
                <div className="flex items-center gap-3 border border-stone-200 dark:border-stone-700 rounded-full px-4 py-1.5">
                  <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="font-bold text-sm text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white">-</button>
                  <span className="font-bold text-sm text-stone-900 dark:text-stone-100">{quantity}</span>
                  <button onClick={() => setQuantity(Math.min(maxQuantity, quantity + 1))} disabled={quantity >= maxQuantity} className="font-bold text-sm text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white disabled:opacity-40">+</button>
                </div>
              </div>
            )}

            <div className="pt-2">
              {!user ? (
                <button
                  onClick={() => navigate("/login")}
                  className="w-full py-3.5 bg-[#1A1918] text-white dark:bg-white dark:text-stone-950 rounded-full font-bold text-xs uppercase tracking-wider hover:bg-[#33302C] dark:hover:bg-stone-200 transition-colors shadow-soft"
                >
                  Login to Buy
                </button>
              ) : (
                <div className="flex gap-3 w-full items-center">
                  <button
                    onClick={() => {
                      addItem(product, quantity, selectedPattern);
                      addToast(`Added ${quantity} ${product.name} to cart!`);
                    }}
                    disabled={isOutOfStock}
                    className="flex-1 py-3.5 bg-[#1A1918] text-white dark:bg-white dark:text-stone-950 rounded-full font-bold text-xs uppercase tracking-wider hover:bg-[#33302C] dark:hover:bg-stone-200 transition-colors flex items-center justify-center gap-2 shadow-soft disabled:opacity-50"
                  >
                    <ShoppingBag size={14} />
                    <span>Add to Cart</span>
                  </button>
                  <button
                    onClick={handleBuyNow}
                    disabled={isOutOfStock}
                    className="flex-1 py-3.5 bg-[#B08D57] text-white rounded-full font-bold text-xs uppercase tracking-wider hover:bg-[#987643] transition-colors flex items-center justify-center gap-2 shadow-[0_10px_25px_rgba(176,141,87,0.3)] disabled:opacity-50"
                  >
                    <span>Buy Now</span>
                  </button>
                  <button
                    onClick={handleWishlist}
                    className={`p-3.5 rounded-full border transition ${
                      isWish
                        ? "border-[#B08D57] bg-[#B08D57]/10 text-[#B08D57]"
                        : "border-stone-200 text-stone-400 hover:text-stone-950 dark:hover:text-stone-100"
                    }`}
                    title="Add to Wishlist"
                  >
                    <Heart size={18} className={isWish ? "fill-current" : ""} />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Layout */}
      <section className="border-t border-stone-200 dark:border-stone-850 pt-8 space-y-6">
        <div className="flex border-b border-stone-150 dark:border-stone-800 pb-2 gap-6">
          {["description", "specifications", "reviews"].map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`text-xs font-bold uppercase tracking-wider pb-2 border-b-2 transition ${
                activeTab === t ? "border-stone-950 text-stone-950 dark:border-white dark:text-white" : "border-transparent text-stone-400"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Tab Panel contents */}
        {activeTab === "description" && (
          <div className="text-xs text-stone-500 leading-relaxed max-w-2xl space-y-2">
            <p>{product.description || "No description available."}</p>
          </div>
        )}

        {activeTab === "specifications" && (
            <div className="max-w-md text-xs space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider">Specifications</h3>
              {Object.entries(product.specifications || {}).filter(([, value]) => String(value || "").trim()).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 border-b border-stone-100 pb-2"><span className="text-stone-400 font-semibold uppercase tracking-wider">{label.replace(/_/g, " ")}</span><span className="font-bold text-right">{value}</span></div>
              ))}
              {product.material ? <div className="flex justify-between gap-4 border-b border-stone-100 pb-2"><span className="text-stone-400 font-semibold uppercase tracking-wider">Material</span><span className="font-bold">{product.material}</span></div> : null}
              {!product.material && !Object.keys(product.specifications || {}).length ? <p className="text-stone-500">No specifications yet.</p> : null}
            </div>
        )}

        {activeTab === "reviews" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Star Breakdown */}
            <div className="md:col-span-1 bg-stone-50 dark:bg-stone-850 p-6 rounded-3xl space-y-4 border border-stone-150">
              <h4 className="font-extrabold text-sm uppercase tracking-wider">Ratings Summary</h4>
                    <div className="flex items-center gap-2">
                <span className="text-3xl font-extrabold">{localReviews.length ? (localReviews.reduce((sum, review) => sum + review.rating, 0) / localReviews.length).toFixed(1) : "—"}</span>
                <div>
                  <div className="flex text-stone-950 dark:text-white">
                    <Star size={14} className="fill-current" />
                    <Star size={14} className="fill-current" />
                    <Star size={14} className="fill-current" />
                    <Star size={14} className="fill-current" />
                    <Star size={14} />
                  </div>
                  <span className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">{localReviews.length ? `Based on ${localReviews.length} reviews` : "No reviews yet."}</span>
                </div>
              </div>

              {!localReviews.length ? <p className="text-sm text-stone-500">No reviews yet.</p> : null}
            </div>

            {/* List and Submission Form */}
            <div className="md:col-span-2 space-y-6">
              {/* Submission Form */}
              {user && (
                <form onSubmit={handleAddReview} className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-850 p-6 rounded-3xl space-y-4 shadow-soft">
                  <h4 className="font-bold text-sm uppercase tracking-wider">Add a review</h4>
                  <div className="flex gap-2 items-center">
                    <span className="text-xs text-stone-500">Select Rating:</span>
                    <select
                      value={newRating}
                      onChange={(e) => setNewRating(Number(e.target.value))}
                      className="border border-stone-200 dark:border-stone-850 bg-stone-50 px-3 py-1.5 rounded-full text-xs font-semibold outline-none"
                    >
                      <option value="5">5 Stars</option>
                      <option value="4">4 Stars</option>
                      <option value="3">3 Stars</option>
                      <option value="2">2 Stars</option>
                      <option value="1">1 Star</option>
                    </select>
                  </div>
                  <textarea
                    rows="3"
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Describe your design and delivery experience..."
                    className="w-full rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs outline-none resize-none"
                  />
                  <button type="submit" className="bg-stone-950 hover:bg-stone-900 text-white dark:bg-white dark:text-stone-950 px-5 py-2 rounded-full text-xs font-bold transition">Submit Review</button>
                </form>
              )}

              {/* Reviews List */}
              <div className="space-y-4">
                {localReviews.length ? localReviews.map((rev) => (
                  <div key={rev.id} className="border-b border-stone-150 pb-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs">{rev.user}</span>
                      <span className="text-[10px] text-stone-400">{rev.date}</span>
                    </div>
                    <div className="flex text-stone-950 dark:text-white">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} size={10} className={i < rev.rating ? "fill-current" : ""} />
                      ))}
                    </div>
                    <p className="text-xs text-stone-500">{rev.comment}</p>
                  </div>
                )) : <p className="text-sm text-stone-500">No reviews yet.</p>}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
