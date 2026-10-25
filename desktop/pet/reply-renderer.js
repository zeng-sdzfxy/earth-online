window.petReply.onReply((value) => {
  document.body.dataset.side = value.side;
  document.querySelector("#label").textContent = value.label;
  document.querySelector("#text").textContent = value.text;
  document.querySelector("#more").hidden = !value.long;
  document.body.dataset.ready = "true";
});
