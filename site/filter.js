const filters = document.querySelector(".filters");
if (filters) {
  const category = filters.querySelector("select");
  const search = filters.querySelector("input");
  const cards = Array.from(document.querySelectorAll("article"));
  function update() {
    let count = 0;
    const q = search.value.trim().toLowerCase();
    for (const card of cards) {
      card.hidden = (category.value && !card.dataset.categories.split(" ").includes(category.value)) ||
        !card.textContent.toLowerCase().includes(q);
      if (!card.hidden) count++;
    }
    filters.querySelector("output").value = count + (count === 1 ? " result" : " results");
  }
  filters.hidden = false;
  filters.addEventListener("input", update);
  update();
}
