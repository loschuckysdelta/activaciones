const path = ({ historial: "/historial", apis: "/apis" })[location.hash.slice(1)];
location.replace(typeof path === "string" ? path : "/usuarios");
