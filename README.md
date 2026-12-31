# नूर ❤️ AI वेबसाइट — Khan ki apni website

Plain Node (zero dependencies) + ek hi halki HTML file. Koi build step nahi,
isliye phone par blank-screen wala masla nahi aana chahiye.
Page weight: index.html ~13KB + noor.webp ~25KB.

## Chalana (local test)
```
node server.js
# http://localhost:3000  (PORT env se badal sakta hai)
```

## Render par deploy (parent karega, Khan ki ijazat se)
1. Is folder ko GitHub repo me daalo (ya Render dashboard se manual deploy).
2. Render → New → Web Service → repo chuno.
3. Runtime: Node, Build Command: khaali, Start Command: `node server.js`.
4. Plan: **Free** se shuru karo. Free par website so jati hai (pehli baar
   khulne me ~1 minute lag sakta hai). Jaagti rakhna ho to chhota
   **Starter $7/month** pack — Khan ko kharch pehle bata kar, uski ijazat se hi.
5. Deploy ke baad `/health` par `{"ok":true}` aana chahiye.

## Dimag (brain)
Server `/api/chat` par baatcheet bhejta hai. Free no-key dimag, is order me:
1. **APIsFreeLLM** (`free-ai`) — uncensored. Muse ke network se 403
   child_safety aaya tha (benign text par bhi); Render ke IP se chal sakta hai.
2. **Vireonix** (`auto`) — live test me jawab diya.
3. **FLM** (`auto`) — live test me jawab diya.
4. **Pollinations** (`openai-fast`) — free limit per network hai.

Jo dimag jawab de, uska naam page ke neeche dikhta hai. Sab band hon to
saaf Hindi error aata hai — koi fixed-jumle wala nakli dimag nahi hai.
Free dimag ki roz ki limit ho sakti hai; unlimited ki guarantee nahi.
Khuli adult baat par kuch dimag rok laga sakte hain (APIsFreeLLM sabse khula hai).

## Privacy
Baatcheet free public dimag ko jati hai. Password ya nijii secret mat bhejo.
Chat history sirf phone ke browser (localStorage) me rehti hai.
