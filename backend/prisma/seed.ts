import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding GiftLK Neon PostgreSQL database...");

  // 1. Default User
  const user = await prisma.user.upsert({
    where: { id: "user-nimali" },
    update: {},
    create: {
      id: "user-nimali",
      name: "Nimali Perera",
      initials: "NP",
      phone: "77 123 4567",
      email: "nimali.perera@example.lk",
      role: "CUSTOMER",
      status: "ACTIVE",
      avatarBg: "#F9CAD4",
      language: "English",
    },
  });

  // 2. Shops
  const shopsData = [
    {
      id: "shop-bloombox",
      slug: "bloombox",
      name: "BloomBox",
      initials: "BB",
      pastelBg: "#F9CAD4",
      district: "Colombo",
      rating: 4.9,
      reviewCount: 148,
      itemCount: 38,
      verified: true,
      followersCount: 1200,
      tagline: "Curated keepsake gift boxes packed fresh in Colombo",
      deliveryFee: 350,
      codAvailable: true,
    },
    {
      id: "shop-teddy",
      slug: "teddy-lk",
      name: "Teddy.lk",
      initials: "TL",
      pastelBg: "#FBE3B5",
      district: "Galle",
      rating: 4.8,
      reviewCount: 112,
      itemCount: 52,
      verified: true,
      followersCount: 980,
      tagline: "Plush gifts, keepsakes & coastal celebration boxes",
      deliveryFee: 400,
      codAvailable: true,
    },
    {
      id: "shop-sweetly",
      slug: "sweetly",
      name: "Sweetly",
      initials: "SW",
      pastelBg: "#D9E8D5",
      district: "Kandy",
      rating: 4.7,
      reviewCount: 86,
      itemCount: 21,
      verified: true,
      followersCount: 740,
      tagline: "Handcrafted Sri Lankan chocolate hampers & sweet boxes",
      deliveryFee: 350,
      codAvailable: true,
    },
    {
      id: "shop-giftora",
      slug: "giftora",
      name: "Giftora",
      initials: "GF",
      pastelBg: "#D6DEF3",
      district: "Colombo",
      rating: 4.6,
      reviewCount: 64,
      itemCount: 17,
      verified: true,
      followersCount: 530,
      tagline: "Playful kids boxes & milestone surprise packs",
      deliveryFee: 350,
      codAvailable: true,
    },
    {
      id: "shop-petalco",
      slug: "petalco",
      name: "PetalCo",
      initials: "PC",
      pastelBg: "#F9CAD4",
      district: "Colombo",
      rating: 4.8,
      reviewCount: 73,
      itemCount: 29,
      verified: true,
      followersCount: 860,
      tagline: "Ceylon tea hampers & botanical gift sets",
      deliveryFee: 350,
      codAvailable: true,
    },
    {
      id: "shop-luxe",
      slug: "luxe",
      name: "Luxe",
      initials: "LX",
      pastelBg: "#FBE3B5",
      district: "Kandy",
      rating: 4.9,
      reviewCount: 91,
      itemCount: 19,
      verified: true,
      followersCount: 640,
      tagline: "Boutique self-care hampers & wedding keepsakes",
      deliveryFee: 400,
      codAvailable: false,
    },
  ];

  for (const s of shopsData) {
    await prisma.shop.upsert({
      where: { id: s.id },
      update: s,
      create: s,
    });
  }

  // 3. Products & Reviews
  const productsData = [
    {
      id: "prod-birthday-surprise",
      slug: "birthday-surprise-box",
      title: "Birthday Surprise Box",
      type: "box",
      price: 4500,
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      district: "Colombo",
      rating: 4.8,
      reviewCount: 32,
      summary: "Includes teddy, chocolates, card",
      description:
        "A thoughtfully curated birthday gift box featuring a soft 20cm plush teddy bear, six handcrafted Sri Lankan milk and dark chocolates, and a thick cotton greeting card personalised with your message.",
      categories: ["Birthday", "Valentine"],
      image: "/images/products/birthday-surprise-pink.jpg",
      gallery: [
        "/images/products/birthday-surprise-pink.jpg",
        "/images/products/dairy-chocolate-set.jpg",
        "/images/products/birthday-surprise-blue.jpg",
        "/images/products/scented-candle.jpg",
      ],
      pastelBg: "#F9CAD4",
      variantsJson: [
        {
          id: "pink",
          label: "Pink",
          image: "/images/products/birthday-surprise-pink.jpg",
          swatchHex: "#F9CAD4",
        },
        {
          id: "blue",
          label: "Blue",
          image: "/images/products/birthday-surprise-blue.jpg",
          swatchHex: "#D6DEF3",
        },
      ],
      deliveryFee: 350,
      codAvailable: true,
      isNewArrival: true,
    },
    {
      id: "prod-choco-love-hamper",
      slug: "choco-love-hamper",
      title: "Choco Love Hamper",
      type: "box",
      price: 3200,
      shopId: "shop-sweetly",
      shopName: "Sweetly",
      district: "Kandy",
      rating: 4.7,
      reviewCount: 24,
      summary: "Includes artisan bars, gold truffles, ribbon",
      description:
        "Packed fresh in Kandy with small-batch milk and 70% dark chocolate bars, hazelnut truffles, and a satin-tied keepsake box.",
      categories: ["Valentine", "Birthday", "Anniversary"],
      image: "/images/products/choco-love-hamper.jpg",
      gallery: [
        "/images/products/choco-love-hamper.jpg",
        "/images/products/dairy-chocolate-set.jpg",
        "/images/products/greeting-card.jpg",
        "/images/products/birthday-surprise-pink.jpg",
      ],
      pastelBg: "#FBE3B5",
      variantsJson: [
        {
          id: "classic",
          label: "Classic Gold",
          image: "/images/products/choco-love-hamper.jpg",
          swatchHex: "#FBE3B5",
        },
        {
          id: "dark",
          label: "Dark Reserve",
          image: "/images/products/dairy-chocolate-set.jpg",
          swatchHex: "#6B5A60",
        },
      ],
      deliveryFee: 350,
      codAvailable: true,
      isNewArrival: true,
    },
    {
      id: "prod-kids-fun-box",
      slug: "kids-fun-box",
      title: "Kids Fun Box",
      type: "box",
      price: 2800,
      shopId: "shop-giftora",
      shopName: "Giftora",
      district: "Colombo",
      rating: 4.6,
      reviewCount: 19,
      summary: "Includes plush bunny, wooden blocks, storybook",
      description:
        "A joyful pastel gift box designed for little ones with a soft knitted bunny, beechwood stacking blocks, colored pencils, and an illustrated keepsake story.",
      categories: ["Kids", "Birthday"],
      image: "/images/products/kids-fun-box.jpg",
      gallery: [
        "/images/products/kids-fun-box.jpg",
        "/images/products/teddy-bear-20cm.jpg",
        "/images/products/greeting-card.jpg",
        "/images/products/birthday-surprise-blue.jpg",
      ],
      pastelBg: "#D6DEF3",
      deliveryFee: 350,
      codAvailable: true,
      isNewArrival: true,
    },
    {
      id: "prod-anniversary-set",
      slug: "anniversary-set",
      title: "Anniversary Set",
      type: "box",
      price: 5900,
      shopId: "shop-teddy",
      shopName: "Teddy.lk",
      district: "Galle",
      rating: 4.9,
      reviewCount: 41,
      summary: "Includes soy candle, brass frame, dried florals",
      description:
        "An understated celebration box with a hand-poured soy candle, brushed brass photo frame, preserved eucalyptus stems, and a wax-sealed note card.",
      categories: ["Anniversary", "Wedding", "Valentine"],
      image: "/images/products/anniversary-set.jpg",
      gallery: [
        "/images/products/anniversary-set.jpg",
        "/images/products/scented-candle.jpg",
        "/images/products/mini-photo-frame.jpg",
        "/images/products/greeting-card.jpg",
      ],
      pastelBg: "#D9E8D5",
      variantsJson: [
        {
          id: "sage",
          label: "Sage",
          image: "/images/products/anniversary-set.jpg",
          swatchHex: "#D9E8D5",
        },
        {
          id: "rose",
          label: "Rose",
          image: "/images/products/luxury-self-care-box.jpg",
          swatchHex: "#F9CAD4",
        },
      ],
      deliveryFee: 400,
      codAvailable: true,
      isNewArrival: true,
    },
    {
      id: "prod-ceylon-tea-hamper",
      slug: "ceylon-tea-spice-hamper",
      title: "Ceylon Tea & Spice Hamper",
      type: "box",
      price: 4200,
      shopId: "shop-petalco",
      shopName: "PetalCo",
      district: "Colombo",
      rating: 4.8,
      reviewCount: 18,
      summary: "Includes 2 loose-leaf tins, wildflower honey, cookies",
      description:
        "Celebrating Sri Lankan craft with highland loose-leaf black & jasmine tea tins, Alba cinnamon quills, wildflower honey, and butter shortbread.",
      categories: ["Wedding", "Anniversary", "Birthday"],
      image: "/images/products/ceylon-tea-hamper.jpg",
      gallery: [
        "/images/products/ceylon-tea-hamper.jpg",
        "/images/products/greeting-card.jpg",
        "/images/products/anniversary-set.jpg",
        "/images/products/choco-love-hamper.jpg",
      ],
      pastelBg: "#F3CFC2",
      deliveryFee: 350,
      codAvailable: true,
      isNewArrival: false,
    },
    {
      id: "prod-luxury-self-care",
      slug: "luxury-self-care-box",
      title: "Luxury Self-Care Box",
      type: "box",
      price: 5400,
      shopId: "shop-luxe",
      shopName: "Luxe",
      district: "Kandy",
      rating: 4.9,
      reviewCount: 27,
      summary: "Includes silk sleep mask, candle, botanical cream",
      description:
        "Designed for slow evenings: mulberry silk sleep mask, botanical hand balm, calming soy candle, and rose petal potpourri in a matte keepsake box.",
      categories: ["Birthday", "Wedding", "Anniversary"],
      image: "/images/products/luxury-self-care-box.jpg",
      gallery: [
        "/images/products/luxury-self-care-box.jpg",
        "/images/products/scented-candle.jpg",
        "/images/products/rose-gold-bracelet.jpg",
        "/images/products/greeting-card.jpg",
      ],
      pastelBg: "#F9CAD4",
      deliveryFee: 400,
      codAvailable: false,
      isNewArrival: false,
    },
    {
      id: "prod-teddy-20cm",
      slug: "teddy-bear-20cm",
      title: "Teddy bear, 20cm",
      type: "item",
      price: 1500,
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      district: "Colombo",
      rating: 4.9,
      reviewCount: 54,
      summary: "Soft 20cm cream plush teddy with crimson bow",
      description:
        "Individually wrapped 20cm plush teddy bear ready to add to any hamper or gift separately.",
      categories: ["Kids", "Birthday", "Valentine"],
      image: "/images/products/teddy-bear-20cm.jpg",
      gallery: ["/images/products/teddy-bear-20cm.jpg"],
      pastelBg: "#F9CAD4",
      deliveryFee: 300,
      codAvailable: true,
      isNewArrival: false,
    },
    {
      id: "prod-rose-gold-bracelet",
      slug: "rose-gold-bracelet",
      title: "Rose gold bracelet",
      type: "item",
      price: 1900,
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      district: "Colombo",
      rating: 4.8,
      reviewCount: 22,
      summary: "Dainty tarnish-resistant heart charm chain",
      description:
        "Delicate rose-gold plated bracelet presented on a soft linen jewelry cushion.",
      categories: ["Valentine", "Anniversary", "Birthday"],
      image: "/images/products/rose-gold-bracelet.jpg",
      gallery: ["/images/products/rose-gold-bracelet.jpg"],
      pastelBg: "#D6DEF3",
      deliveryFee: 300,
      codAvailable: true,
      isNewArrival: false,
    },
  ];

  for (const p of productsData) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: p,
      create: p,
    });
  }

  const reviewsData = [
    {
      id: "rev-1",
      productId: "prod-birthday-surprise",
      author: "Dilini",
      rating: 5,
      comment: "Beautiful packing and arrived on time.",
      createdAt: "2 days ago",
    },
    {
      id: "rev-2",
      productId: "prod-birthday-surprise",
      author: "Kasun",
      rating: 5,
      comment: "My wife loved it. The card message was perfect.",
      createdAt: "1 week ago",
    },
    {
      id: "rev-3",
      productId: "prod-choco-love-hamper",
      author: "Sanduni",
      rating: 5,
      comment: "Chocolates stayed cool and tasted amazing.",
      createdAt: "3 days ago",
    },
    {
      id: "rev-4",
      productId: "prod-anniversary-set",
      author: "Amaya",
      rating: 5,
      comment: "Looks even better in person. Loved the brass frame.",
      createdAt: "4 days ago",
    },
  ];

  for (const r of reviewsData) {
    await prisma.review.upsert({
      where: { id: r.id },
      update: r,
      create: r,
    });
  }

  // 4. Box Sizes & Builder Items
  const boxSizes = [
    {
      id: "small",
      name: "Small box",
      shortLabel: "Small",
      maxItems: 3,
      price: 500,
      dimensions: "18 × 18 × 8 cm",
    },
    {
      id: "medium",
      name: "Medium box",
      shortLabel: "Medium",
      maxItems: 5,
      price: 800,
      dimensions: "25 × 22 × 10 cm",
    },
    {
      id: "large",
      name: "Large box",
      shortLabel: "Large",
      maxItems: 8,
      price: 1200,
      dimensions: "32 × 28 × 12 cm",
    },
  ];

  for (const bs of boxSizes) {
    await prisma.builderBoxSize.upsert({
      where: { id: bs.id },
      update: bs,
      create: bs,
    });
  }

  const builderItems = [
    {
      id: "item-teddy-20cm",
      shopId: "shop-bloombox",
      name: "Teddy bear, 20cm",
      price: 1500,
      category: "Toys",
      image: "/images/products/teddy-bear-20cm.jpg",
      pastelBg: "#F9CAD4",
    },
    {
      id: "item-dairy-choco",
      shopId: "shop-bloombox",
      name: "Dairy chocolate set",
      price: 600,
      category: "Chocolates",
      image: "/images/products/dairy-chocolate-set.jpg",
      pastelBg: "#FBE3B5",
    },
    {
      id: "item-rose-bracelet",
      shopId: "shop-bloombox",
      name: "Rose gold bracelet",
      price: 1900,
      category: "Watches",
      image: "/images/products/rose-gold-bracelet.jpg",
      pastelBg: "#D6DEF3",
    },
    {
      id: "item-scented-candle",
      shopId: "shop-bloombox",
      name: "Scented candle",
      price: 900,
      category: "Chocolates",
      image: "/images/products/scented-candle.jpg",
      pastelBg: "#D9E8D5",
    },
    {
      id: "item-greeting-card",
      shopId: "shop-bloombox",
      name: "Greeting card",
      price: 250,
      category: "Cards",
      image: "/images/products/greeting-card.jpg",
      pastelBg: "#F9CAD4",
    },
    {
      id: "item-mini-frame",
      shopId: "shop-bloombox",
      name: "Mini photo frame",
      price: 1100,
      category: "Cards",
      image: "/images/products/mini-photo-frame.jpg",
      pastelBg: "#FBE3B5",
    },
  ];

  for (const bi of builderItems) {
    await prisma.builderItem.upsert({
      where: { id: bi.id },
      update: bi,
      create: bi,
    });
  }

  // 5. Orders
  const ordersData = [
    {
      id: "ord-1042",
      orderNumber: "1042",
      title: "Birthday Surprise Box",
      subtitle: "Order #1042 · Shipped",
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      userId: user.id,
      customerName: "Nimali Perera",
      district: "Kandy",
      deliveryAddress: "42 Peradeniya Road, Kandy",
      paymentMethod: "cod",
      status: "Shipped",
      subtotal: 4500,
      deliveryFee: 350,
      total: 4850,
      image: "/images/products/birthday-surprise-pink.jpg",
      pastelBg: "#F9CAD4",
    },
    {
      id: "ord-1043",
      orderNumber: "1043",
      title: "Custom box · BloomBox",
      subtitle: "Order #1043 · Packed",
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      userId: user.id,
      customerName: "Nimali Perera",
      district: "Colombo",
      deliveryAddress: "18 Park Street, Colombo 02",
      paymentMethod: "card",
      status: "Packed",
      subtotal: 3500,
      deliveryFee: 350,
      total: 3850,
      image: "/images/products/dairy-chocolate-set.jpg",
      pastelBg: "#FBE3B5",
    },
    {
      id: "ord-1044",
      orderNumber: "1044",
      title: "Choco Love Hamper",
      subtitle: "Order #1044 · Delivered",
      shopId: "shop-sweetly",
      shopName: "Sweetly",
      userId: user.id,
      customerName: "Nimali Perera",
      district: "Kandy",
      deliveryAddress: "42 Peradeniya Road, Kandy",
      paymentMethod: "cod",
      status: "Delivered",
      subtotal: 3200,
      deliveryFee: 350,
      total: 3550,
      image: "/images/products/choco-love-hamper.jpg",
      pastelBg: "#D6DEF3",
    },
  ];

  for (const o of ordersData) {
    await prisma.order.upsert({
      where: { id: o.id },
      update: o,
      create: o,
    });
  }

  // 6. Conversations & Messages
  const convBloom = await prisma.conversation.upsert({
    where: { id: "conv-bloombox" },
    update: {},
    create: {
      id: "conv-bloombox",
      shopId: "shop-bloombox",
      shopName: "BloomBox",
      shopInitials: "BB",
      shopPastelBg: "#F9CAD4",
      subject: "Birthday Surprise Box",
      lastMessage: "Yes, we can add a name card for Rs. 200",
      lastTime: "2m",
      unreadCount: 2,
      isOrderRelated: true,
    },
  });

  const convMessages = [
    {
      id: "msg-1",
      conversationId: convBloom.id,
      sender: "buyer",
      text: "Hi! Can you add a name card?",
      timestamp: "10:14 AM",
    },
    {
      id: "msg-2",
      conversationId: convBloom.id,
      sender: "seller",
      text: "Yes, we can add a name card for Rs. 200.",
      timestamp: "10:16 AM",
    },
    {
      id: "msg-3",
      conversationId: convBloom.id,
      sender: "buyer",
      text: "Great, please add it.",
      timestamp: "10:17 AM",
    },
  ];

  for (const m of convMessages) {
    await prisma.message.upsert({
      where: { id: m.id },
      update: m,
      create: m,
    });
  }

  const convSweetly = await prisma.conversation.upsert({
    where: { id: "conv-sweetly" },
    update: {},
    create: {
      id: "conv-sweetly",
      shopId: "shop-sweetly",
      shopName: "Sweetly",
      shopInitials: "SW",
      shopPastelBg: "#D9E8D5",
      subject: "Order #1043",
      lastMessage: "Your order is packed and ready to ship",
      lastTime: "1h",
      unreadCount: 1,
      isOrderRelated: true,
    },
  });

  await prisma.message.upsert({
    where: { id: "msg-4" },
    update: {},
    create: {
      id: "msg-4",
      conversationId: convSweetly.id,
      sender: "seller",
      text: "Hi Nimali! Your order is packed and ready to ship from Kandy.",
      timestamp: "9:30 AM",
    },
  });

  // 7. Stories
  for (const shop of shopsData) {
    const story = await prisma.shopStory.upsert({
      where: { shopId: shop.id },
      update: {},
      create: {
        id: `story-${shop.slug}`,
        shopId: shop.id,
        shopName: shop.name,
        initials: shop.initials,
        pastelBg: shop.pastelBg,
        viewed: shop.id === "shop-petalco" || shop.id === "shop-luxe",
      },
    });

    await prisma.storySlide.upsert({
      where: { id: `slide-${shop.slug}-1` },
      update: {},
      create: {
        id: `slide-${shop.slug}-1`,
        storyId: story.id,
        image:
          shop.id === "shop-sweetly"
            ? "/images/products/choco-love-hamper.jpg"
            : shop.id === "shop-teddy"
            ? "/images/products/anniversary-set.jpg"
            : shop.id === "shop-giftora"
            ? "/images/products/kids-fun-box.jpg"
            : shop.id === "shop-petalco"
            ? "/images/products/ceylon-tea-hamper.jpg"
            : shop.id === "shop-luxe"
            ? "/images/products/luxury-self-care-box.jpg"
            : "/images/products/birthday-surprise-pink.jpg",
        caption: `Fresh gift boxes packed today at ${shop.name} (${shop.district}).`,
        ctaLabel: `Explore ${shop.name}`,
        ctaHref: `/explore?shop=${encodeURIComponent(shop.name)}`,
        postedAt: "1h ago",
      },
    });
  }

  // 8. Saved Addresses, Wishlist, Follows & Seller Applications
  await prisma.savedAddress.upsert({
    where: { id: "addr-1" },
    update: {},
    create: {
      id: "addr-1",
      userId: user.id,
      label: "Home (Kandy)",
      recipient: "Nimali Perera",
      phone: "+94 77 123 4567",
      street: "42 Peradeniya Road",
      city: "Kandy",
      district: "Kandy",
      isDefault: true,
    },
  });

  await prisma.wishlistItem.upsert({
    where: {
      userId_productId: {
        userId: user.id,
        productId: "prod-birthday-surprise",
      },
    },
    update: {},
    create: {
      userId: user.id,
      productId: "prod-birthday-surprise",
    },
  });

  await prisma.shopFollow.upsert({
    where: {
      userId_shopId: {
        userId: user.id,
        shopId: "shop-sweetly",
      },
    },
    update: {},
    create: {
      userId: user.id,
      shopId: "shop-sweetly",
    },
  });

  const apps = [
    {
      id: "app-1",
      shopName: "Ceylon Crafts",
      ownerName: "Ruwan Jayasinghe",
      district: "Galle",
      phone: "+94 71 442 9810",
      category: "Artisan Keepsakes",
      submittedAt: "2h ago",
      status: "PENDING" as const,
    },
    {
      id: "app-2",
      shopName: "Velvet Ribbon",
      ownerName: "Ishara Silva",
      district: "Colombo",
      phone: "+94 77 889 1204",
      category: "Wedding Favors",
      submittedAt: "5h ago",
      status: "PENDING" as const,
    },
    {
      id: "app-3",
      shopName: "Kandy Cocoa",
      ownerName: "Malith Bandara",
      district: "Kandy",
      phone: "+94 76 310 5541",
      category: "Chocolates",
      submittedAt: "1d ago",
      status: "APPROVED" as const,
    },
  ];

  for (const a of apps) {
    await prisma.sellerApplication.upsert({
      where: { id: a.id },
      update: a,
      create: a,
    });
  }

  console.log("GiftLK seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
