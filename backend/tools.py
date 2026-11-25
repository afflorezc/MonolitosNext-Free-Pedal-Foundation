from __future__ import annotations

from typing import Any


_ZONAS = [
    ("Z1", "Recuperación activa", 0, 55, "Recuperación y pedaleo suave", "30-90 min"),
    ("Z2", "Resistencia aeróbica", 56, 75, "Base aeróbica y fondo", "1-5 h"),
    ("Z3", "Tempo", 76, 90, "Ritmo sostenido y economía", "20-90 min en bloques"),
    ("Z4", "Umbral láctico", 91, 105, "Mejora del FTP y del umbral", "8-30 min en bloques"),
    ("Z5", "VO2max", 106, 120, "Potencia aeróbica máxima", "3-8 min por serie"),
    ("Z6", "Capacidad anaeróbica", 121, 150, "Ataques y esfuerzos cortos", "30 s-3 min por serie"),
    ("Z7", "Neuromuscular", 151, None, "Sprints máximos", "5-20 s por sprint"),
]

_SESIONES = {
    "Z1": ("Recuperación activa", "Z1", 0.45, "Pedaleo muy suave, sin presión, para favorecer la recuperación."),
    "Z2": ("Resistencia aeróbica", "Z2", 0.68, "Rodaje continuo a intensidad conversacional para construir base."),
    "Z2_largo": ("Fondo largo", "Z2", 0.68, "Salida larga a ritmo cómodo, cuidando la hidratación y la alimentación."),
    "Z3": ("Tempo", "Z3", 0.83, "Bloques sostenidos a ritmo cómodamente duro."),
    "Z4": ("Umbral", "Z4", 0.98, "Intervalos de 8-15 min cerca del FTP con recuperación entre bloques."),
    "Z5": ("VO2max", "Z5", 1.12, "Series de 3-5 min a intensidad alta con recuperación completa."),
    "Z6": ("Anaeróbico", "Z6", 1.35, "Repeticiones cortas e intensas de 30 s a 2 min."),
    "Z7": ("Sprint", "Z7", 1.6, "Sprints máximos de 5-15 s con recuperación amplia."),
    "tecnica": ("Técnica y cadencia", "Z2", 0.65, "Trabajo de cadencia, posición y manejo de la bici."),
}

_PLANTILLAS = {
    "general": ["Z2", "Z4", "Z2_largo", "Z5", "Z1", "Z3", "Z6"],
    "resistencia": ["Z2", "Z3", "Z4", "Z2_largo", "Z1", "Z5", "tecnica"],
    "fondo": ["Z2", "Z2_largo", "Z3", "Z4", "Z1", "Z5", "tecnica"],
    "potencia": ["Z4", "Z5", "Z2", "Z6", "Z1", "Z3", "Z2_largo"],
    "velocidad": ["Z6", "Z5", "Z2", "Z7", "Z1", "Z4", "Z3"],
}

_DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]

_DISTRIBUCION = {
    1: [2],
    2: [1, 5],
    3: [1, 3, 5],
    4: [1, 2, 4, 5],
    5: [1, 2, 3, 5, 6],
    6: [1, 2, 3, 4, 5, 6],
    7: [0, 1, 2, 3, 4, 5, 6],
}

_FACTOR_NIVEL = {"principiante": 0.8, "intermedio": 1.0, "avanzado": 1.2}

_FACTOR_DURACION = {
    "Z1": 0.7,
    "Z2": 1.0,
    "Z2_largo": 1.6,
    "Z3": 0.9,
    "Z4": 0.85,
    "Z5": 0.8,
    "Z6": 0.75,
    "Z7": 0.7,
    "tecnica": 0.9,
}


def calcular_zonas_potencia(ftp_watts: int) -> dict[str, Any]:
    ftp = int(ftp_watts)
    if ftp < 50 or ftp > 2000:
        raise ValueError("El FTP debe estar entre 50 y 2000 vatios.")
    zonas = []
    for codigo, nombre, pct_min, pct_max, proposito, duracion in _ZONAS:
        if pct_max is None:
            rango = f"> {round(ftp * pct_min / 100)} W"
            porcentaje = f">{pct_min}%"
        elif pct_min == 0:
            rango = f"< {round(ftp * pct_max / 100)} W"
            porcentaje = f"<{pct_max}%"
        else:
            rango = f"{round(ftp * pct_min / 100)}-{round(ftp * pct_max / 100)} W"
            porcentaje = f"{pct_min}-{pct_max}%"
        zonas.append(
            {
                "zona": codigo,
                "nombre": nombre,
                "rango_watts": rango,
                "porcentaje_ftp": porcentaje,
                "proposito": proposito,
                "duracion_tipica": duracion,
            }
        )
    return {
        "ftp_watts": ftp,
        "zonas": zonas,
        "nota": "Zonas basadas en el modelo de 7 zonas de Coggan. Ajusta los rangos según tu respuesta individual.",
    }


def calcular_tss(
    duracion_minutos: float,
    ftp_watts: float,
    np_watts: float | None = None,
    intensidad_pct: float | None = None,
) -> dict[str, Any]:
    duracion = float(duracion_minutos)
    ftp = float(ftp_watts)
    if duracion <= 0:
        raise ValueError("La duración debe ser mayor que cero.")
    if ftp <= 0:
        raise ValueError("El FTP debe ser mayor que cero.")
    if np_watts is None:
        if intensidad_pct is None:
            raise ValueError("Indica np_watts o intensidad_pct.")
        if intensidad_pct <= 0:
            raise ValueError("La intensidad debe ser mayor que cero.")
        np_valor = ftp * float(intensidad_pct) / 100
    else:
        np_valor = float(np_watts)
        if np_valor <= 0:
            raise ValueError("La potencia normalizada debe ser mayor que cero.")
    intensidad = np_valor / ftp
    tss = (duracion * 60 * intensidad**2) / 3600 * 100
    if tss < 50:
        interpretacion = "Carga baja: sesión de recuperación o rodaje suave."
    elif tss < 100:
        interpretacion = "Carga moderada: sesión sostenible con buena recuperación."
    elif tss < 150:
        interpretacion = "Carga alta: sesión exigente; vigila la recuperación."
    elif tss < 250:
        interpretacion = "Carga muy alta: propia de entrenamientos clave o salidas largas."
    else:
        interpretacion = "Carga extrema: reservada para eventos o bloques muy específicos."
    return {
        "duracion_minutos": round(duracion, 1),
        "ftp_watts": round(ftp, 1),
        "np_watts": round(np_valor, 1),
        "intensidad_ftp_pct": round(intensidad * 100, 1),
        "tss": round(tss, 1),
        "interpretacion": interpretacion,
    }


def generar_plan_semanal(
    nivel: str,
    dias_disponibles: int,
    objetivo: str,
    horas_semanales: float | None = None,
) -> dict[str, Any]:
    nivel_normalizado = str(nivel).strip().lower()
    objetivo_normalizado = str(objetivo).strip().lower()
    if nivel_normalizado not in _FACTOR_NIVEL:
        raise ValueError("El nivel debe ser principiante, intermedio o avanzado.")
    if objetivo_normalizado not in _PLANTILLAS:
        raise ValueError("El objetivo debe ser resistencia, potencia, velocidad, fondo o general.")
    dias = int(dias_disponibles)
    if dias < 1 or dias > 7:
        raise ValueError("Los días disponibles deben estar entre 1 y 7.")
    if horas_semanales is None:
        horas = {"principiante": 4.0, "intermedio": 6.0, "avanzado": 8.0}[nivel_normalizado]
    else:
        horas = float(horas_semanales)
        if horas <= 0:
            raise ValueError("Las horas semanales deben ser mayores que cero.")
    base = (horas * 60 / dias) * _FACTOR_NIVEL[nivel_normalizado]
    dias_entreno = _DISTRIBUCION[dias]
    claves = _PLANTILLAS[objetivo_normalizado][:dias]
    plan = []
    tss_total = 0.0
    for indice_dia, clave in zip(dias_entreno, claves):
        nombre, zona, intensidad, descripcion = _SESIONES[clave]
        duracion = max(30, round(base * _FACTOR_DURACION[clave]))
        if clave == "Z2_largo":
            duracion = max(duracion, 90)
        tss = duracion / 60 * intensidad**2 * 100
        tss_total += tss
        plan.append(
            {
                "dia": _DIAS[indice_dia],
                "sesion": nombre,
                "zona": zona,
                "duracion_minutos": duracion,
                "intensidad_ftp_pct": round(intensidad * 100),
                "descripcion": descripcion,
                "tss_estimado": round(tss),
            }
        )
    recomendaciones = [
        "Progresa la carga semanal de forma gradual, sin aumentos bruscos.",
        "Incluye al menos un día de descanso completo si entrenas cinco días o más.",
        "Ajusta la intensidad según tu fatiga, sueño y sensaciones, no solo según el plan.",
        "Usa el TSS como referencia de carga, no como un objetivo rígido.",
    ]
    if nivel_normalizado == "principiante":
        recomendaciones.insert(
            0,
            "Prioriza la constancia, la técnica y la recuperación antes de buscar intensidad alta.",
        )
    elif nivel_normalizado == "avanzado":
        recomendaciones.insert(
            0,
            "Separa las sesiones intensas y planifica semanas de descarga cada 3-4 semanas.",
        )
    return {
        "nivel": nivel_normalizado,
        "objetivo": objetivo_normalizado,
        "dias_disponibles": dias,
        "horas_semanales": round(horas, 1),
        "plan": plan,
        "tss_semanal_estimado": round(tss_total),
        "recomendaciones": recomendaciones,
    }


TOOL_SPECS = [
    {
        "type": "function",
        "function": {
            "name": "calcular_zonas_potencia",
            "description": "Calcula las 7 zonas de potencia de ciclismo (modelo de Coggan) a partir del FTP en vatios.",
            "parameters": {
                "type": "object",
                "properties": {
                    "ftp_watts": {
                        "type": "integer",
                        "description": "FTP del ciclista en vatios.",
                        "minimum": 50,
                        "maximum": 2000,
                    }
                },
                "required": ["ftp_watts"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calcular_tss",
            "description": "Estima el TSS (Training Stress Score) de una sesión a partir de su duración y del FTP.",
            "parameters": {
                "type": "object",
                "properties": {
                    "duracion_minutos": {
                        "type": "number",
                        "description": "Duración total de la sesión en minutos.",
                    },
                    "ftp_watts": {
                        "type": "number",
                        "description": "FTP del ciclista en vatios.",
                    },
                    "np_watts": {
                        "type": "number",
                        "description": "Potencia normalizada de la sesión en vatios. Si no se conoce, usa intensidad_pct.",
                    },
                    "intensidad_pct": {
                        "type": "number",
                        "description": "Intensidad media como porcentaje del FTP, por ejemplo 75 para Z2.",
                    },
                },
                "required": ["duracion_minutos", "ftp_watts"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "generar_plan_semanal",
            "description": "Genera una rutina semanal de entrenamiento de ciclismo adaptada al nivel, los días disponibles y el objetivo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "nivel": {
                        "type": "string",
                        "enum": ["principiante", "intermedio", "avanzado"],
                        "description": "Nivel del ciclista.",
                    },
                    "dias_disponibles": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 7,
                        "description": "Número de días por semana que puede entrenar.",
                    },
                    "objetivo": {
                        "type": "string",
                        "enum": ["resistencia", "potencia", "velocidad", "fondo", "general"],
                        "description": "Objetivo principal del entrenamiento.",
                    },
                    "horas_semanales": {
                        "type": "number",
                        "minimum": 1,
                        "maximum": 30,
                        "description": "Horas disponibles por semana, si se conocen.",
                    },
                },
                "required": ["nivel", "dias_disponibles", "objetivo"],
            },
        },
    },
]


_TOOL_FUNCTIONS = {
    "calcular_zonas_potencia": calcular_zonas_potencia,
    "calcular_tss": calcular_tss,
    "generar_plan_semanal": generar_plan_semanal,
}


def execute_tool(name: str, arguments: dict[str, Any]) -> dict[str, Any]:
    function = _TOOL_FUNCTIONS.get(name)
    if function is None:
        return {"error": f"Herramienta desconocida: {name}"}
    if not isinstance(arguments, dict):
        return {"error": "Los argumentos deben ser un objeto JSON."}
    try:
        return function(**arguments)
    except TypeError as exc:
        return {"error": f"Argumentos inválidos: {exc}"}
    except ValueError as exc:
        return {"error": str(exc)}
    except Exception as exc:
        return {"error": f"Error ejecutando {name}: {exc}"}
