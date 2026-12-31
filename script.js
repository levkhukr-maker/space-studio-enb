(() => {
  const hero = document.getElementById("heroContent");
  if (hero) requestAnimationFrame(() => hero.classList.add("visible"));
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
