"""
Geolocation utilities for geofencing functionality.
"""
from geopy.distance import geodesic


def calculate_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate the distance between two GPS coordinates in meters.
    
    Args:
        lat1: Latitude of first point
        lon1: Longitude of first point
        lat2: Latitude of second point
        lon2: Longitude of second point
    
    Returns:
        Distance in meters
    """
    point1 = (lat1, lon1)
    point2 = (lat2, lon2)
    distance = geodesic(point1, point2).meters
    return distance


def is_within_geofence(
    student_lat: float,
    student_lon: float,
    class_lat: float,
    class_lon: float,
    radius_meters: float
) -> bool:
    """
    Check if a student's location is within the geofence radius of a class.
    
    Args:
        student_lat: Student's latitude
        student_lon: Student's longitude
        class_lat: Class location latitude
        class_lon: Class location longitude
        radius_meters: Allowed radius in meters
    
    Returns:
        True if student is within radius, False otherwise
    """
    distance = calculate_distance(student_lat, student_lon, class_lat, class_lon)
    return distance <= radius_meters

