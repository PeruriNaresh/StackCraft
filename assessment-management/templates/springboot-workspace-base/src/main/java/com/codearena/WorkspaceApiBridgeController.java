package com.codearena;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.*;

/**
 * Dynamically bridges live HTTP requests from the Postman-style IDE API Client
 * to the candidate's actual compiled Spring @Service beans inside the running JVM.
 */
@RestController
public class WorkspaceApiBridgeController {

    private final ApplicationContext context;

    @Autowired
    public WorkspaceApiBridgeController(ApplicationContext context) {
        this.context = context;
    }

    @GetMapping("/api/routes")
    public Map<String, Object> listRoutes() {
        List<String> routes = new ArrayList<>();
        routes.add("GET /api/health");
        routes.add("GET /api/routes");
        if (findBeanBySimpleName("UserValidationService") != null) {
            routes.add("POST /api/v1/users/validate");
        }
        if (findBeanBySimpleName("OrderDiscountService") != null) {
            routes.add("POST /api/v1/orders/discount");
        }
        if (findBeanBySimpleName("InventoryService") != null) {
            routes.add("POST /api/v1/inventory/reserve");
        }
        if (findBeanBySimpleName("LoanEligibilityService") != null) {
            routes.add("POST /api/v1/loans/evaluate");
        }
        if (findBeanBySimpleName("UserProfileController") != null) {
            routes.add("GET /api/users/{userId}");
        }
        if (findBeanBySimpleName("AccountService") != null) {
            routes.add("POST /api/v1/accounts");
        }
        return Map.of("activeEndpoints", routes);
    }

    @PostMapping("/api/v1/users/validate")
    public ResponseEntity<Object> validateUser(@RequestBody(required = false) Map<String, Object> body) {
        Object bean = findBeanBySimpleName("UserValidationService");
        if (bean == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "UserValidationService bean not loaded in this level"));
        }
        Map<String, Object> payload = body != null ? body : Map.of();
        String email = payload.get("email") != null ? String.valueOf(payload.get("email")) : null;
        int age = payload.get("age") instanceof Number n ? n.intValue() : parseIntSafe(payload.get("age"), 0);
        String password = payload.get("password") != null ? String.valueOf(payload.get("password")) : null;

        return invokeServiceMethod(bean, List.of("validateUser", "validate"), new Object[]{email, age, password});
    }

    @PostMapping("/api/v1/orders/discount")
    public ResponseEntity<Object> calculateDiscount(@RequestBody(required = false) Map<String, Object> body) {
        Object bean = findBeanBySimpleName("OrderDiscountService");
        if (bean == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "OrderDiscountService bean not loaded in this level"));
        }
        Map<String, Object> payload = body != null ? body : Map.of();
        double orderTotal = payload.get("orderTotal") instanceof Number n ? n.doubleValue()
                : (payload.get("orderAmount") instanceof Number n2 ? n2.doubleValue() : 100.0);
        String tier = payload.get("customerTier") != null ? String.valueOf(payload.get("customerTier")) : "REGULAR";
        boolean isFirstOrder = Boolean.TRUE.equals(payload.get("isFirstOrder"));

        return invokeServiceMethod(bean, List.of("calculateDiscount"), new Object[]{orderTotal, tier, isFirstOrder});
    }

    @PostMapping("/api/v1/inventory/reserve")
    public ResponseEntity<Object> reserveInventory(@RequestBody(required = false) Map<String, Object> body) {
        Object bean = findBeanBySimpleName("InventoryService");
        if (bean == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "InventoryService bean not loaded in this level"));
        }
        Map<String, Object> payload = body != null ? body : Map.of();
        String sku = payload.get("sku") != null ? String.valueOf(payload.get("sku")) : "SKU-100";
        int requestedQty = parseIntSafe(payload.get("requestedQty"), 1);
        int availableStock = parseIntSafe(payload.get("availableStock"), 10);

        return invokeServiceMethod(bean, List.of("reserve"), new Object[]{sku, requestedQty, availableStock});
    }

    @PostMapping("/api/v1/loans/evaluate")
    public ResponseEntity<Object> evaluateLoan(@RequestBody(required = false) Map<String, Object> body) {
        Object bean = findBeanBySimpleName("LoanEligibilityService");
        if (bean == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "LoanEligibilityService bean not loaded in this level"));
        }
        Map<String, Object> payload = body != null ? body : Map.of();
        int creditScore = parseIntSafe(payload.get("creditScore"), 700);
        double annualIncome = payload.get("annualIncome") instanceof Number n ? n.doubleValue() : 80000.0;
        double existingDebt = payload.get("existingDebt") instanceof Number n ? n.doubleValue() : 15000.0;
        return invokeServiceMethod(bean, List.of("evaluate"), new Object[]{creditScore, annualIncome, existingDebt});
    }

    @PostMapping("/api/v1/accounts")
    public ResponseEntity<Object> createAccount(@RequestBody(required = false) Map<String, Object> body) {
        Object bean = findBeanBySimpleName("AccountService");
        if (bean == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("error", "AccountService bean not loaded in this level"));
        }
        try {
            Map<String, Object> payload = body != null ? body : Map.of();
            String name = payload.get("name") != null ? String.valueOf(payload.get("name")) : "Enterprise User";
            String accountType = payload.get("accountType") != null ? String.valueOf(payload.get("accountType")) : null;

            Class<?> dtoClass = Class.forName("com.codearena.service.AccountService$AccountDTO");
            Object dto = dtoClass.getConstructor(String.class, String.class).newInstance(name, accountType);
            Method m = bean.getClass().getMethod("createAccount", dtoClass);
            Object res = m.invoke(bean, dto);
            return ResponseEntity.ok(res);
        } catch (InvocationTargetException ite) {
            return mapExceptionResponse(ite.getTargetException());
        } catch (Throwable t) {
            return mapExceptionResponse(t);
        }
    }

    private Object findBeanBySimpleName(String simpleName) {
        for (String name : context.getBeanDefinitionNames()) {
            try {
                Class<?> type = context.getType(name);
                if (type != null && type.getSimpleName().contains(simpleName)) {
                    return context.getBean(name);
                }
            } catch (Throwable ignored) {}
        }
        return null;
    }

    private ResponseEntity<Object> invokeServiceMethod(Object bean, List<String> candidateNames, Object[] args) {
        try {
            Method target = null;
            for (Method m : bean.getClass().getMethods()) {
                if (candidateNames.contains(m.getName()) && m.getParameterCount() == args.length) {
                    target = m;
                    break;
                }
            }
            if (target == null) {
                return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED)
                        .body(Map.of("error", "Method not found on service bean: " + candidateNames));
            }
            Object result = target.invoke(bean, args);
            System.out.flush();
            System.err.flush();
            return ResponseEntity.ok(result != null ? result : Map.of("result", "null"));
        } catch (InvocationTargetException ite) {
            return mapExceptionResponse(ite.getTargetException());
        } catch (Throwable t) {
            return mapExceptionResponse(t);
        } finally {
            System.out.flush();
            System.err.flush();
        }
    }

    private ResponseEntity<Object> mapExceptionResponse(Throwable cause) {
        String excType = cause.getClass().getSimpleName();
        String msg = cause.getMessage() != null ? cause.getMessage() : excType;
        HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
        if (cause instanceof IllegalArgumentException) {
            status = HttpStatus.BAD_REQUEST;
        } else if (cause instanceof IllegalStateException) {
            status = HttpStatus.CONFLICT;
        } else if (cause instanceof UnsupportedOperationException) {
            status = HttpStatus.NOT_IMPLEMENTED;
        }

        // Emit complete Java stack trace to stderr so Server Logs & App Logs show exact root cause + line numbers
        System.err.println("[RUNTIME-EXCEPTION] " + cause.getClass().getName() + ": " + msg);
        cause.printStackTrace(System.err);
        System.err.flush();
        System.out.flush();

        StringWriter sw = new StringWriter();
        cause.printStackTrace(new PrintWriter(sw));
        List<String> frames = Arrays.stream(sw.toString().split("\\r?\\n"))
                .limit(20)
                .toList();

        Map<String, Object> err = new LinkedHashMap<>();
        err.put("status", status.value());
        err.put("error", status.getReasonPhrase());
        err.put("exception", cause.getClass().getName());
        err.put("message", msg);
        err.put("stackTrace", frames);
        return ResponseEntity.status(status).body(err);
    }

    private int parseIntSafe(Object val, int fallback) {
        if (val instanceof Number n) return n.intValue();
        if (val == null) return fallback;
        try { return Integer.parseInt(String.valueOf(val)); } catch (Exception e) { return fallback; }
    }
}
