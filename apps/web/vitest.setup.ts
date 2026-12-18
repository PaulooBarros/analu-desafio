// Adiciona matchers do DOM como toBeInTheDocument() ao expect do Vitest.
import "@testing-library/jest-dom/vitest";

// O jsdom não calcula layout nem rolagem, então não tem scrollIntoView. Nos testes, não faz nada.
Element.prototype.scrollIntoView = function scrollIntoView() {};
