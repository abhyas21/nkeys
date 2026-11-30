import { useEffect, useState, useRef } from "react";
import {
  getProducts,
  getCategories,
  createProduct,
  updateProduct,
  deleteProduct,
  replaceProductImages,
  createCategory,
  getProductImageUrl
} from "../services/database";
import { useToast } from "../context/ToastContext";
import { uploadProductImages } from "../lib/productImageStorage";
import {
  Plus,
  Edit2,
  Trash2,
  X,
  Upload,
  ChevronDown,
  Check,
  Package,
  Tag,
  IndianRupee
} from "lucide-react";

export default function ProductsManager() {
  const { addToast } = useToast();
  const formRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const [imageError, setImageError] = useState("");

  // Form State
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: "",
    discount_price: "",
    stock: "0",
    stock_d: "0",
    stock_k: "0",
    category_id: "",
    images: [],
    is_active: true,
    sku: "",
    cost_price: "",
    low_stock_threshold: "5",
    weight_grams: "",
    length: "",
    width: "",
    height: "",
    thickness: "",
    material: "",
    specifications: ""
  });

  // Modal State for + Add New Category
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);

  // Load Products and Categories
  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    try {
      setLoading(true);
      const [prodData, catData] = await Promise.all([
        getProducts({ includeInactive: true, force: true }),
        getCategories()
      ]);

      setProducts(prodData || []);

      setCategories((catData || []).sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      console.error("Error loading products/categories:", err);
      if (addToast) addToast("Failed to load products");
    } finally {
      setLoading(false);
    }
  }

  // Handle Image Upload (up to 5 images)
  const uploadFiles = async (files) => {
    if (!files.length) return;

    const remainingSlots = 5 - formData.images.length;
    if (remainingSlots <= 0) {
      if (addToast) addToast("Maximum 5 images allowed");
      return;
    }

    const filesToProcess = files.slice(0, remainingSlots);
    try {
      setImageError("");
      setImageUploading(true);
      setImageProgress(0);
      const result = await uploadProductImages(filesToProcess, setImageProgress);
      setFormData((prev) => ({ ...prev, images: [...prev.images, ...result.urls].slice(0, 5) }));
      if (result.warning && addToast) addToast(`Images saved with fallback: ${result.warning}`);
    } catch (error) {
      setImageError(error.message || "Image upload failed");
      if (addToast) addToast(error.message || "Image upload failed");
    } finally {
      setImageUploading(false);
    }
  };

  const handleImageUpload = (e) => uploadFiles(Array.from(e.target.files || []));
  const handleImageDrop = (e) => {
    e.preventDefault();
    uploadFiles(Array.from(e.dataTransfer.files || []).filter((file) => file.type.startsWith("image/")));
  };
  const handleImageReorder = (from, to) => {
    if (from === to) return;
    setFormData((prev) => {
      const images = [...prev.images];
      const [moved] = images.splice(from, 1);
      images.splice(to, 0, moved);
      return { ...prev, images };
    });
  };

  const handleRemoveImage = (indexToRemove) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, idx) => idx !== indexToRemove)
    }));
  };

  // Create New Category Modal Handler
  const handleCreateCategory = async (e) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();

    if (!trimmed) {
      setCategoryError("Please enter a category name");
      return;
    }

    // Check duplicate
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      setCategoryError("Category already exists");
      return;
    }

    setSavingCategory(true);
    try {
      const generatedId = `cat-${trimmed.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${Date.now().toString(36)}`;
      let savedCat = null;
      try {
        savedCat = await createCategory({ id: generatedId, name: trimmed });
      } catch (err) {
        console.warn("DB createCategory fallback:", err);
      }

      const newCatObj = savedCat || { id: generatedId, name: trimmed };

      // Update categories list and select it
      setCategories((prev) => [...prev, newCatObj].sort((a, b) => a.name.localeCompare(b.name)));
      setFormData((prev) => ({ ...prev, category_id: newCatObj.id }));

      setIsCategoryModalOpen(false);
      setNewCategoryName("");
      setCategoryError("");
      if (addToast) addToast(`Category "${trimmed}" created & selected!`);
    } catch (err) {
      setCategoryError("Failed to save category. Please try again.");
    } finally {
      setSavingCategory(false);
    }
  };

  // Edit Existing Product
  const handleEdit = (product) => {
    setEditingProduct(product);
    setShowForm(true);
    const existingImages = [];
    if (product.image_url) existingImages.push(product.image_url);
    if (Array.isArray(product.gallery)) {
      product.gallery.forEach((g) => {
        if (g && !existingImages.includes(g)) existingImages.push(g);
      });
    }
    if (Array.isArray(product.product_images)) {
      product.product_images
        .slice()
        .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0))
        .forEach((image) => {
          if (image.image_url && !existingImages.includes(image.image_url)) existingImages.push(image.image_url);
        });
    }

    setFormData({
      name: product.name || "",
      description: product.description || "",
      price: product.price?.toString() || "",
      discount_price: product.discount_price?.toString() || "",
      stock: (product.stock ?? product.inventory ?? 0).toString(),
      stock_d: Number(product.stock_d ?? 0).toString(),
      stock_k: Number(product.stock_k ?? 0).toString(),
      category_id: product.category_id || product.categories?.id || "",
      images: existingImages.slice(0, 5)
      ,is_active: product.is_active !== false,
      sku: product.sku || "",
      cost_price: product.cost_price?.toString() || "",
      low_stock_threshold: product.low_stock_threshold?.toString() || "5",
      weight_grams: product.weight_grams?.toString() || "",
      length: product.length?.toString() || "",
      width: product.width?.toString() || "",
      height: product.height?.toString() || "",
      thickness: product.thickness?.toString() || "",
      material: product.material || "",
      specifications: Object.entries(product.specifications || {}).map(([key, value]) => `${key}: ${value}`).join("\n")
    });

    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingProduct(null);
    setShowForm(false);
    setFormData({
      name: "",
      description: "",
      price: "",
      discount_price: "",
      stock: "0",
      stock_d: "0",
      stock_k: "0",
      category_id: "",
      images: []
      ,is_active: true, sku: "", cost_price: "", low_stock_threshold: "5", weight_grams: "", length: "", width: "", height: "", thickness: "", material: "", specifications: ""
    });
  };

  // Delete Product
  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}"?`)) return;
    try {
      await deleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      if (addToast) addToast("Product deleted successfully");
    } catch (err) {
      console.error("Error deleting product:", err);
      if (addToast) addToast("Failed to delete product");
    }
  };

  // Submit Product (Create or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      if (addToast) addToast("Product name is required");
      return;
    }
    if (!formData.category_id) {
      if (addToast) addToast("Please select a category");
      return;
    }
    const stockD = Number(formData.stock_d);
    const stockK = Number(formData.stock_k);
    if (!Number.isInteger(stockD) || stockD < 0 || !Number.isInteger(stockK) || stockK < 0) {
      if (addToast) addToast("D and K pattern stock must be whole numbers greater than or equal to zero");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim(),
        price: parseFloat(formData.price) || 0,
        discount_price: formData.discount_price ? parseFloat(formData.discount_price) : null,
        stock: stockD + stockK,
        inventory: stockD + stockK,
        stock_d: stockD,
        stock_k: stockK,
        category_id: formData.category_id,
        image_url: formData.images[0] || "/hero-keychain.svg",
        gallery: formData.images
        ,is_active: formData.is_active,
        sku: formData.sku.trim() || null,
        cost_price: formData.cost_price ? parseFloat(formData.cost_price) : null,
        low_stock_threshold: parseInt(formData.low_stock_threshold, 10) || 0,
        weight_grams: formData.weight_grams ? parseFloat(formData.weight_grams) : null,
        length: formData.length ? parseFloat(formData.length) : null,
        width: formData.width ? parseFloat(formData.width) : null,
        height: formData.height ? parseFloat(formData.height) : null,
        thickness: formData.thickness ? parseFloat(formData.thickness) : null,
        material: formData.material.trim() || null,
        specifications: Object.fromEntries(formData.specifications.split("\n").map((line) => line.split(":")).filter(([key, value]) => key?.trim() && value?.trim()).map(([key, ...value]) => [key.trim(), value.join(":").trim()]))
      };

      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        await replaceProductImages(editingProduct.id, formData.images);
        if (addToast) addToast("Product updated successfully!");
      } else {
        const newProduct = await createProduct({
          id: `prod-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          ...payload
        });
        await replaceProductImages(newProduct.id || payload.id, formData.images);
        if (addToast) addToast("Product created successfully!");
      }

      handleCancelEdit();
      await loadData();
    } catch (err) {
      console.error("[PRODUCT SAVE]", { operation: err.operation || (editingProduct ? "products.update" : "products.insert"), table: err.table || "products", message: err.message, code: err.code, details: err.details, hint: err.hint, status: err.status, error: err });
      if (addToast) addToast(err.message || "Failed to save product. Check the browser console for the Supabase operation details.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-10 max-w-6xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
        <h1 className="text-2xl font-bold font-serif text-stone-900">Products Management</h1>
        <p className="text-xs text-stone-500 mt-1">
          Add, edit, manage inventory, and categorize your storefront products.
        </p>
        </div>
        <button type="button" onClick={() => { setEditingProduct(null); setShowForm(true); }} className="inline-flex items-center gap-2 rounded-full bg-black px-5 py-3 text-sm font-bold text-white"><Plus size={16} /> Add Product</button>
      </div>

      {/* Product Form Card */}
      {showForm && <div
        ref={formRef}
        className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-sm transition"
      >
        <div className="flex items-center justify-between pb-5 border-b border-stone-100 mb-6">
          <h2 className="text-lg font-bold font-serif text-stone-900">
            {editingProduct ? `Edit: ${editingProduct.name}` : "Add New Product"}
          </h2>
          {editingProduct && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="text-xs font-semibold text-stone-500 hover:text-stone-800 transition"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Product Name */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Product Name *
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="e.g. Vintage Brass Custom Keychain"
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs"
            />
          </div>

          <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={formData.is_active} onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })} /> Active on storefront</label>

          {/* Pricing Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                Regular Price (₹) *
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                placeholder="299"
                className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                Discount / Sale Price (₹)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formData.discount_price}
                onChange={(e) => setFormData({ ...formData, discount_price: e.target.value })}
                placeholder="Optional, e.g. 199"
                className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[['sku','SKU'], ['cost_price','Cost Price'], ['low_stock_threshold','Low Stock Alert'], ['weight_grams','Weight (grams)'], ['length','Length'], ['width','Width'], ['height','Height'], ['thickness','Thickness']].map(([key, label]) => (
              <label key={key} className="block"><span className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">{label}{key === 'stock' ? ' *' : ''}</span><input type={key === 'sku' ? 'text' : 'number'} min={key === 'sku' ? undefined : '0'} step={key === 'sku' || key === 'stock' || key === 'low_stock_threshold' ? '1' : 'any'} required={key === 'stock'} value={formData[key]} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57]" /></label>
            ))}
            <label className="block"><span className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">Material</span><input value={formData.material} onChange={(e) => setFormData({ ...formData, material: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57]" /></label>
          </div>

          <section className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">Inventory</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[['stock_d', 'D Pattern Stock'], ['stock_k', 'K Pattern Stock']].map(([key, label]) => (
                <label key={key} className="block"><span className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">{label} *</span><input type="number" min="0" step="1" required value={formData[key]} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57]" /></label>
              ))}
              <div><span className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">Total Stock</span><output className="block w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm font-bold">{(Number(formData.stock_d) || 0) + (Number(formData.stock_k) || 0)} units</output></div>
            </div>
          </section>

          <label className="block"><span className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">Specifications</span><textarea rows={4} value={formData.specifications} onChange={(e) => setFormData({ ...formData, specifications: e.target.value })} placeholder="Color: Black\nFinish: Matte" className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57]" /><span className="mt-1 block text-[11px] text-stone-400">One `Name: Value` specification per line.</span></label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Category Dropdown with Arrow & + Add New Category Trigger */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
                  Category *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsCategoryModalOpen(true);
                    setCategoryError("");
                  }}
                  className="text-[11px] font-semibold text-[#B08D57] hover:text-[#91713d] hover:underline transition"
                >
                  + Add New Category
                </button>
              </div>

              <div className="relative">
                <select
                  required
                  value={formData.category_id}
                  onChange={(e) => {
                    if (e.target.value === "__add_new__") {
                      setIsCategoryModalOpen(true);
                      setCategoryError("");
                    } else {
                      setFormData({ ...formData, category_id: e.target.value });
                    }
                  }}
                  className="w-full appearance-none px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs pr-10 cursor-pointer text-stone-800"
                >
                  <option value="" disabled>Select Category</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                  <option value="__add_new__" className="font-bold text-[#B08D57]">
                    + Add New Category...
                  </option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-stone-400">
                  <ChevronDown size={16} />
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
              Description
            </label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="High quality laser-cut acrylic keychain with double-sided print..."
              className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs"
            />
          </div>

          {/* 5-Image Upload Engine */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
                Product Images ({formData.images.length}/5)
              </label>
              <span className="text-[11px] text-stone-400">First image will be the cover image</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {/* Existing Image Slots with Remove Button */}
              {formData.images.map((imgSrc, index) => (
                <div
                  key={index}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", String(index))}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); handleImageReorder(Number(e.dataTransfer.getData("text/plain")), index); }}
                  className="relative aspect-square rounded-2xl overflow-hidden border border-stone-200 bg-stone-50 group"
                >
                  <img
                    src={getProductImageUrl(imgSrc)}
                    alt={`Preview ${index + 1}`}
                    className="w-full h-full object-contain p-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(index)}
                    className="absolute top-1.5 right-1.5 p-1 bg-black/70 hover:bg-black text-white rounded-full transition shadow-sm"
                    title="Remove Image"
                  >
                    <X size={12} />
                  </button>
                  {index === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 bg-[#B08D57] text-white text-[9px] font-bold px-2 py-0.5 rounded-md shadow-xs">
                      Primary
                    </span>
                  )}
                </div>
              ))}

              {/* Upload Trigger (visible if less than 5 images) */}
              {formData.images.length < 5 && (
                <label onDragOver={(e) => e.preventDefault()} onDrop={handleImageDrop} className="col-span-2 sm:col-span-5 min-h-32 sm:min-h-40 rounded-2xl border-2 border-dashed border-stone-200 hover:border-[#B08D57] bg-stone-50/50 hover:bg-stone-50 flex flex-col items-center justify-center cursor-pointer transition p-4 text-center group">
                  <Upload size={20} className="text-stone-400 group-hover:text-[#B08D57] mb-1 transition" />
                  <span className="text-[10px] font-bold text-stone-600 group-hover:text-[#B08D57]">
                    {imageUploading ? `Uploading ${imageProgress}%` : "Drop or Upload"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            {imageError && <p className="mt-2 text-xs font-medium text-rose-600">{imageError}</p>}
            <p className="mt-2 text-[11px] text-stone-400">Drag previews to reorder. The first image is synchronized to the main product image.</p>
          </div>

          {/* Submit Action Button */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-4 py-3 bg-black text-white font-semibold rounded-lg hover:bg-gray-800 transition-colors shadow-sm disabled:opacity-50"
          >
            {submitting
              ? "Saving Product..."
              : editingProduct
                ? "Update Product"
                : "Add Product"
            }
          </button>
        </form>
      </div>}

      {/* Modal Dialog: + Add New Category */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-stone-200 space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-serif font-bold text-base text-stone-900">Add New Category</h3>
              <button
                type="button"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setNewCategoryName("");
                  setCategoryError("");
                }}
                className="text-stone-400 hover:text-stone-700 transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Category Name *
                </label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value);
                    if (categoryError) setCategoryError("");
                  }}
                  placeholder="e.g. Leather, Neon, Vintage"
                  className="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-sm outline-none focus:border-[#B08D57] transition shadow-xs"
                  autoFocus
                />
                {categoryError && (
                  <p className="text-xs text-rose-500 font-medium mt-1">{categoryError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCategoryModalOpen(false);
                    setNewCategoryName("");
                    setCategoryError("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="px-5 py-2 rounded-xl bg-[#1A1918] hover:bg-[#33302C] text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {savingCategory ? "Saving..." : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Existing Products List Table */}
      <div className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100 mb-6">
          <h2 className="text-lg font-bold font-serif text-stone-900">
            Catalog Inventory ({products.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products" className="rounded-full border border-stone-200 px-4 py-2 text-xs" />
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="rounded-full border border-stone-200 px-4 py-2 text-xs"><option value="all">All Categories</option>{categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}</select>
          </div>
        </div>

        {loading ? (
          <div className="text-center py-12 text-stone-400 text-xs">Loading products catalog...</div>
        ) : products.length === 0 ? (
          <div className="text-center py-12 text-stone-400 text-xs">No products in catalog yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <th className="pb-3">Product</th>
                  <th className="pb-3">Category</th>
                  <th className="pb-3">Price</th>
                  <th className="pb-3">Total Stock</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {products.filter((prod) => (categoryFilter === "all" || String(prod.category_id) === String(categoryFilter)) && prod.name.toLowerCase().includes(search.toLowerCase())).map((prod) => {
                  const categoryName =
                    categories.find((c) => String(c.id) === String(prod.category_id))?.name ||
                    prod.categories?.name ||
                    "General";

                  return (
                    <tr key={prod.id} className="hover:bg-stone-50/60 transition group">
                      <td className="py-3 flex items-center gap-3">
                        <img
                          src={getProductImageUrl(prod.image_url)}
                          alt={prod.name}
                          className="w-11 h-11 object-contain p-1 rounded-xl border border-stone-200 shrink-0"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "/hero-keychain.svg";
                          }}
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 text-xs sm:text-sm truncate">
                            {prod.name}
                          </p>
                          <p className="text-[11px] text-stone-400 truncate max-w-xs">
                            {prod.description || "No description"}
                          </p>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className="inline-block bg-stone-100 text-stone-700 text-[11px] font-semibold px-2.5 py-1 rounded-full">
                          {categoryName}
                        </span>
                      </td>
                      <td className="py-3 font-semibold text-stone-900 text-xs sm:text-sm">
                        ₹{prod.discount_price || prod.price}
                        {prod.discount_price && (
                          <span className="text-[10px] text-stone-400 line-through ml-1.5">
                            ₹{prod.price}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-xs font-bold text-stone-700">
                        <span>{Number(prod.stock_d || 0) + Number(prod.stock_k || 0)} units</span>
                        <span className="ml-2 text-[10px] text-stone-500">D:{Number(prod.stock_d || 0)} K:{Number(prod.stock_k || 0)}</span>
                        <span className={`ml-2 rounded-full px-2 py-1 text-[10px] ${prod.is_active === false ? "bg-stone-200 text-stone-500" : Number(prod.stock ?? 0) <= 0 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{prod.is_active === false ? "Inactive" : Number(prod.stock ?? 0) <= 0 ? "Out of stock" : "Active"}</span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleEdit(prod)}
                            className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition"
                            title="Edit Product"
                          >
                            <Edit2 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(prod.id, prod.name)}
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                            title="Delete Product"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
