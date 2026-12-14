import { afterEach, expect, it, vi } from "vitest";
import { parseProductUrl, resolveProductUrl } from "@/lib/urlParse";

afterEach(()=>vi.unstubAllGlobals());
it.each([
  ["https://www.amazon.in/Sony-WH-1000XM5/dp/B09XS7JWHH?tag=demo","Amazon India","B09XS7JWHH","Sony WH 1000XM5"],
  ["http://amazon.in/gp/product/B09XS7JWHH/ref=demo","Amazon India","B09XS7JWHH",""],
  ["https://www.flipkart.com/samsung-galaxy-s24-fe/p/itm01ab23?pid=MOBH4ZW3KVA7FZRZ","Flipkart","MOBH4ZW3KVA7FZRZ","samsung galaxy s24 fe"],
  ["https://www.croma.com/sony-headphones/p/261984","Croma","261984","sony headphones"],
])("reads %s without fetching the product",async(url,store,productId,title)=>{
  const fetcher=vi.fn(); vi.stubGlobal("fetch",fetcher);
  expect(await resolveProductUrl(url)).toMatchObject({store,productId,title});
  expect(fetcher).not.toHaveBeenCalled();
});
it.each(["bad","ftp://amazon.in/dp/B09XS7JWHH","https://amazon.in.example.com/dp/B09XS7JWHH",
  "https://a.co@other.example/p/1","https://x@croma.com/p/2345","https://amzn.in:8443/a",
  "https://example.com/p/12","https://amazon.in/dp/bad","https://croma.com/%ZZ/p/123","https://flipkart.com/"])
("rejects invalid product input %s",url=>expect(()=>parseProductUrl(url)).toThrow());

it("follows at most three allowlisted redirect requests and stops at the retailer",async()=>{
  const fetcher=vi.fn()
    .mockResolvedValueOnce(Response.redirect("https://a.co/share"))
    .mockResolvedValueOnce(Response.redirect("https://dl.flipkart.com/s/share"))
    .mockResolvedValueOnce(Response.redirect("https://www.croma.com/speaker/p/123456"));
  vi.stubGlobal("fetch",fetcher);
  expect((await resolveProductUrl("https://amzn.in/share")).productId).toBe("123456");
  expect(fetcher.mock.calls.map(([url])=>url.hostname)).toEqual(["amzn.in","a.co","dl.flipkart.com"]);
  expect(fetcher.mock.calls[0][1]).toMatchObject({method:"HEAD",redirect:"manual",signal:expect.any(AbortSignal)});
});
it("rejects blocked redirects and redirect loops",async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.redirect("https://other.example/item"));
  vi.stubGlobal("fetch",fetcher);
  await expect(resolveProductUrl("https://a.co/abc")).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(1);
  fetcher.mockClear().mockResolvedValue(Response.redirect("https://amzn.in/again"));
  await expect(resolveProductUrl("https://amzn.in/again")).rejects.toThrow(/redirects/);
  expect(fetcher).toHaveBeenCalledTimes(3);
});
