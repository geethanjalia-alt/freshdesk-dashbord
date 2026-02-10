from flask import jsonify, request
from . import api_bp
import pandas as pd
import os
from utils.create_reports import handle_first_response_time, analyze_clients, prepare_pod_data, analyze_pods, closed_tickets_by_issue_owner_and_client, closed_tickets_by_issue_owner_and_client_by_client, analyze_categories, generate_summary, get_category_counts, analyze_issue_types, analyze_issue_related_to    # Add this import
# Global dataframe - loaded once at module import
from utils.freshdesk_util import get_all_tickets_df
from utils.freshdesk_util import get_open_tickets_df

# Base path configuration
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, 'data')

_df = None
_all_tickets_df_cache = None
_all_tickets_df_cache_date = None
_open_tickets_df_cache = None
_open_tickets_df_cache_date = None

def load_dataframe():
    """Load and prepare the global dataframe"""
    global _df
    if _df is None:
        csv_path = os.path.join(DATA_DIR, 'all_tickets_df.csv')
        _df = pd.read_csv(csv_path)
        
        # Ensure updated_at is datetime and normalize to UTC (done once)
        if 'updated_at' in _df.columns:
            _df['updated_at'] = pd.to_datetime(_df['updated_at'], errors='coerce', utc=True)
            # Normalize to UTC: convert if timezone-aware, localize if naive
            valid_dates = _df['updated_at'].dropna()
            if not valid_dates.empty:
                if valid_dates.iloc[0].tz is not None:
                    # Convert existing timezone to UTC
                    _df['updated_at'] = _df['updated_at'].dt.tz_convert('UTC')
                else:
                    # Localize naive datetimes to UTC
                    _df['updated_at'] = _df['updated_at'].dt.tz_localize('UTC')

        _df = _df[_df['group_name'].isin(["Omni POD 1","Omni POD 2","Omni POD 3","Omni POD 4"])]
        _df['is_escalated'] = _df['is_escalated'].map(lambda x: "sla_violated" if x else "within_sla")
    return _df

def load_all_tickets_df(run_date_str=None):
    """
    Load and cache the all tickets dataframe (fetched from API).
    For 'live' data, we cache it once and reuse it to avoid multiple API calls.
    
    Parameters:
    -----------
    run_date_str : str, optional
        Date string in format "YYYY-MM-DDTHH:MM:SSZ" for updated_since parameter.
        If None, uses a default recent date.
    
    Returns:
    --------
    pd.DataFrame: Cached DataFrame containing all tickets
    """
    global _all_tickets_df_cache, _all_tickets_df_cache_date
    
    # Use default date if not provided (30 days ago to get recent tickets)
    if run_date_str is None:
        from datetime import datetime, timedelta
        default_date = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%dT00:00:00Z")
        run_date_str = default_date
    
    # If cache exists and date matches (or we're using default), return cached version
    if _all_tickets_df_cache is not None:
        # For 'live' data, we can reuse the cache regardless of exact date
        # since we want all recent tickets anyway
        print(f"Using cached all_tickets_df (cached date: {_all_tickets_df_cache_date})")
        return _all_tickets_df_cache
    
    # Fetch and cache
    print(f"Loading all tickets from Freshdesk API (updated_since: {run_date_str})...")
    _all_tickets_df_cache = get_all_tickets_df(run_date_str)
    _all_tickets_df_cache_date = run_date_str
    print(f"Loaded {len(_all_tickets_df_cache)} tickets into cache")
    return _all_tickets_df_cache

def load_open_tickets_df():
    """
    Load and cache the open tickets dataframe (fetched from API).
    For 'live' data, we cache it once and reuse it to avoid multiple API calls.
    
    Returns:
    --------
    pd.DataFrame: Cached DataFrame containing open tickets
    """
    global _open_tickets_df_cache, _open_tickets_df_cache_date
    
    # If cache exists, return cached version
    if _open_tickets_df_cache is not None:
        print(f"Using cached open_tickets_df (cached date: {_open_tickets_df_cache_date})")
        return _open_tickets_df_cache
    
    # Fetch and cache
    from datetime import datetime
    cache_date = datetime.now().strftime("%Y-%m-%dT%H:%M:%SZ")
    print(f"Loading open tickets from Freshdesk API...")
    _open_tickets_df_cache = get_open_tickets_df()
    _open_tickets_df_cache_date = cache_date
    print(f"Loaded {len(_open_tickets_df_cache)} open tickets into cache")
    return _open_tickets_df_cache

# Initialize on module load
df = load_dataframe()

def get_date_range(data_type, run_date):
    """
    Calculate start and end dates based on data_type and run_date.
    
    Parameters:
    -----------
    data_type : str
        Type of data: 'live', 'last_month', 'last_3_months', or 'month_wise'
    run_date : pandas.Timestamp
        Reference date in UTC
    
    Returns:
    --------
    start_date : pandas.Timestamp or None
        Start date for filtering (None for 'live')
    end_date : pandas.Timestamp or None
        End date for filtering (None for 'live')
    """
    if data_type == 'live':
        return None, None
    elif data_type == 'last_month':
        # Last month: from 1st day of previous month to last day of previous month
        start_date = (run_date - pd.DateOffset(months=1)).replace(day=1)
        end_date = (run_date.replace(day=1) - pd.Timedelta(days=1))
        if start_date.tz is None:
            start_date = start_date.tz_localize('UTC')
        if end_date.tz is None:
            end_date = end_date.tz_localize('UTC')
        return start_date, end_date
    elif data_type in ['last_3_months', 'month_wise']:
        # Last 3 months: from 1st day of month, 3 months before run_date to end of previous month
        start_date = (run_date - pd.DateOffset(months=3)).replace(day=1)
        end_date = (run_date.replace(day=1) - pd.Timedelta(days=1))
        if start_date.tz is None:
            start_date = start_date.tz_localize('UTC')
        if end_date.tz is None:
            end_date = end_date.tz_localize('UTC')
        return start_date, end_date
    else:
        return None, None

@api_bp.route('/data/client_analytics', methods=['GET'])
def get_client_analytics():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    try:
        # Filter dataframe based on data_type
        if data_type == 'live':
            # For live data, get all tickets for today
            df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
            # Pass to analyze_clients - it will calculate total and closed tickets
            results, client_performance, client_monthly = analyze_clients(df_filtered, data_type)
        elif data_type in ['last_month', 'last_3_months', 'month_wise']:
            df_filtered = df_copy[
                (df_copy['updated_at'] >= start_date) &
                (df_copy['updated_at'] <= end_date)
            ]
            results, client_performance, client_monthly = analyze_clients(df_filtered, data_type)
        else:
            df_filtered = df_copy
            results, client_performance, client_monthly = analyze_clients(df_filtered, data_type)
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Convert to dict records and replace NaN values
        client_perf_dict = client_performance.to_dict('records') if client_performance is not None else []
        results_dict = results if isinstance(results, dict) else {}
        client_monthly_dict = client_monthly.to_dict('records') if client_monthly is not None else []
        
        # Replace NaN values
        client_perf_dict = replace_nan(client_perf_dict)
        results_dict = replace_nan(results_dict)
        client_monthly_dict = replace_nan(client_monthly_dict)
        
        response_data = {
            'results': results_dict,
            'client_performance': client_perf_dict,
        }
        
        if client_monthly is not None:
            response_data['client_monthly'] = client_monthly_dict
        else:
            response_data['client_monthly'] = None
            
        return jsonify(response_data)
    except Exception as e:
        import traceback
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500


@api_bp.route('/data/first_response_analytics', methods=['GET'])
def get_first_response_analytics():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        df_filtered = handle_first_response_time(df_filtered)
        
        # Convert to dict records
        results = df_filtered.to_dict('records')
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Replace NaN values in results
        results = replace_nan(results)
        
        response_data = {
            'results': results,
        }
            
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500


@api_bp.route('/data/pod_analytics', methods=['GET'])
def get_pod_analytics():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        df_filtered = prepare_pod_data(df_filtered)

        results, pod_performance = analyze_pods(df_filtered, data_type)
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Convert to dict records and replace NaN values
        pod_perf_dict = pod_performance.to_dict('records') if pod_performance is not None else []
        results_dict = results if isinstance(results, dict) else {}
        
        # Replace NaN values in both results and pod_performance
        pod_perf_dict = replace_nan(pod_perf_dict)
        results_dict = replace_nan(results_dict)
        
        response_data = {
            'results': results_dict,
            'pod_performance': pod_perf_dict,
        }
        
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/closed_tickets_analytics', methods=['GET'])
def get_closed_tickets_by_issue_owner_and_client():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        df_filtered = closed_tickets_by_issue_owner_and_client(df_filtered, data_type)

        
        response_data = {
            'results': df_filtered.to_dict('records'),
        }
            
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/closed_tickets_analytics_by_client', methods=['GET'])
def get_closed_tickets_by_issue_owner_and_client_by_client():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        df_filtered = closed_tickets_by_issue_owner_and_client_by_client(df_filtered, data_type)        
        response_data = {
            'results': df_filtered
        }
            
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500



@api_bp.route('/data/categories_analytics', methods=['GET'])
def get_categories_analytics():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        category_counts, subcategory_counts, field_analysis = analyze_categories(df_filtered, data_type)
        
        # field_analysis is a dictionary where each value is a DataFrame
        # Convert each DataFrame to records
        field_analysis_dict = {}
        for label, df_field in field_analysis.items():
            field_analysis_dict[label] = df_field.to_dict('records')
        
        response_data = {
            'category_counts': category_counts.to_dict('records'),
            'subcategory_counts': subcategory_counts.to_dict('records'),
            'field_analysis': field_analysis_dict
        }
            
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500



@api_bp.route('/data/summary_analytics', methods=['GET'])
def get_summary_analytics():
        
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        summary, agent_performance = generate_summary(df_filtered, data_type)
        
        # Convert summary DataFrame to dictionary
        # For live data, summary is a single-row DataFrame
        # For last_month, last_3_months, and month_wise, summary is a multi-row DataFrame
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        if data_type == 'live':
            # For live, return as a single object (first record)
            summary_dict = summary.to_dict('records')[0] if not summary.empty else {}
        else:
            # For last_month, last_3_months, and month_wise, return as array of records
            summary_dict = summary.to_dict('records') if not summary.empty else []
        
        agent_perf_dict = agent_performance.to_dict('records') if agent_performance is not None and not agent_performance.empty else []
        
        # Replace NaN values with None for JSON serialization
        summary_dict = replace_nan(summary_dict)
        agent_perf_dict = replace_nan(agent_perf_dict)
        
        response_data = {
            'summary': summary_dict
        }
            
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/category_counts', methods=['GET'])
def get_category_counts_analytics():
    """
    Get aggregated category counts for visualization (pie charts, etc.)
    """
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    top_n = request.args.get('top_n', type=int) or request.headers.get('top_n', type=int) or 10
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise&top_n=10'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        category_counts = get_category_counts(df_filtered, data_type, top_n)
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Convert to dict records and replace NaN values
        category_counts_dict = category_counts.to_dict('records') if category_counts is not None and not category_counts.empty else []
        category_counts_dict = replace_nan(category_counts_dict)
        
        response_data = {
            'results': category_counts_dict
        }
        
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/issue_analysis', methods=['GET'])
def get_issue_analysis():
    """
    Get issue type analysis (category metrics, subcategory metrics, response time distribution)
    """
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        category_metrics, subcategory_metrics, response_time_distribution = analyze_issue_types(df_filtered, data_type)
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Convert to dict records and replace NaN values
        category_metrics_dict = category_metrics.to_dict('records') if category_metrics is not None and not category_metrics.empty else []
        subcategory_metrics_dict = subcategory_metrics.to_dict('records') if subcategory_metrics is not None and not subcategory_metrics.empty else []
        response_time_dist_dict = response_time_distribution.to_dict('records') if response_time_distribution is not None and not response_time_distribution.empty else []
        
        # Replace NaN values
        category_metrics_dict = replace_nan(category_metrics_dict)
        subcategory_metrics_dict = replace_nan(subcategory_metrics_dict)
        response_time_dist_dict = replace_nan(response_time_dist_dict)
        
        response_data = {
            'category_metrics': category_metrics_dict,
            'subcategory_metrics': subcategory_metrics_dict,
            'response_time_distribution': response_time_dist_dict
        }
        
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/issue_related_to_analytics', methods=['GET'])
def get_issue_related_to_analytics():
    """
    Get analytics for issue_related_to column (e.g., Picklist release, Picklist configuration, etc.)
    """
    data_type = request.args.get('data_type') or request.headers.get('data_type', 'month_wise')
    run_date = request.args.get('run_date') or request.headers.get('run_date')
    
    if not run_date:
        return jsonify({
            'error': 'run_date parameter is required',
            'hint': 'Send as query parameter: ?run_date=2024-01-15&data_type=month_wise'
        }), 400
    
    # Validate data_type
    if data_type not in ['live', 'last_month', 'last_3_months', 'month_wise']:
        return jsonify({
            'error': f'Invalid data_type: {data_type}',
            'valid_values': ['live', 'last_month', 'last_3_months', 'month_wise']
        }), 400

    # Get a copy of the global dataframe to avoid modifying it
    df_copy = df.copy()

    # Convert run_date to UTC timezone-aware datetime
    run_date = pd.to_datetime(run_date, utc=True)
    
    if pd.isna(run_date):
        return jsonify({
            'error': 'Invalid run_date format',
            'hint': 'Use format: YYYY-MM-DD (e.g., 2024-01-15)'
        }), 400

    # Get date range based on data_type
    start_date, end_date = get_date_range(data_type, run_date)

    # Filter dataframe based on data_type
    if data_type == 'live':
        df_filtered = load_all_tickets_df(run_date.strftime("%Y-%m-%dT00:00:00Z"))
        # df_filtered = load_open_tickets_df()
    elif data_type in ['last_month', 'last_3_months', 'month_wise']:
        df_filtered = df_copy[
            (df_copy['updated_at'] >= start_date) &
            (df_copy['updated_at'] <= end_date)
        ]
    else:
        df_filtered = df_copy

    try:
        issue_related_metrics = analyze_issue_related_to(df_filtered, data_type)
        
        # Recursive function to replace NaN with None
        import numpy as np
        import math
        
        def replace_nan(obj):
            """Recursively replace NaN values with None for JSON serialization"""
            if isinstance(obj, dict):
                return {k: replace_nan(v) for k, v in obj.items()}
            elif isinstance(obj, list):
                return [replace_nan(item) for item in obj]
            elif isinstance(obj, float) and (math.isnan(obj) or np.isnan(obj)):
                return None
            return obj
        
        # Convert to dict records and replace NaN values
        issue_related_dict = issue_related_metrics.to_dict('records') if issue_related_metrics is not None and not issue_related_metrics.empty else []
        issue_related_dict = replace_nan(issue_related_dict)
        
        response_data = {
            'results': issue_related_dict
        }
        
        return jsonify(response_data)
    except Exception as e:
        import traceback    
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500

@api_bp.route('/data/pod_structure', methods=['GET'])
def get_pod_structure():
    """
    Get POD structure from CSV file.
    Returns pod information including lead, Sr TDEs, and TDEs.
    """
    try:
        csv_path = os.path.join(DATA_DIR, 'POD_Omni_Success_Structure.csv')
        print(f"Reading POD structure from: {csv_path}")
        df = pd.read_csv(csv_path)
        print(f"Loaded CSV with {len(df)} rows")
        
        pods = {}
        
        for _, row in df.iterrows():
            pod_name = row['POD']
            pod_lead = str(row['POD Lead']).strip() if pd.notna(row['POD Lead']) else ''
            sr_tde = str(row['Sr TDE']).strip() if pd.notna(row['Sr TDE']) else ''
            tdes = str(row['TDEs']).strip() if pd.notna(row['TDEs']) else ''
            
            # Extract names from Sr TDE (names are separated by @)
            sr_tde_names = []
            if sr_tde:
                # Split by @ and filter out empty strings
                # The string starts with @, so first element will be empty
                sr_tde_parts = [name.strip() for name in sr_tde.split('@') if name.strip()]
                sr_tde_names = sr_tde_parts
            
            # Extract names from TDEs (names are separated by @)
            tde_names = []
            if tdes:
                # Split by @ and filter out empty strings
                # The string starts with @, so first element will be empty
                tde_parts = [name.strip() for name in tdes.split('@') if name.strip()]
                tde_names = tde_parts
            
            # Combine all members (Sr TDEs + TDEs)
            all_members = sr_tde_names + tde_names
            
            # Clean pod lead name (remove @ if present)
            lead_name = pod_lead.replace('@', '').strip() if pod_lead else ''
            
            # Parse clients string (format: "1. Client1 2. Client2 3. Client3...")
            clients_str = str(row['Clients']).strip() if pd.notna(row['Clients']) else ''
            clients_list = []
            if clients_str:
                import re
                # Pattern to match numbered list items: number, period, optional space, then text until next number or end
                # This handles formats like "1. Client1 2. Client2" or "1.Client1 2.Client2"
                client_matches = re.findall(r'\d+\.\s*([^0-9]+?)(?=\s*\d+\.|$)', clients_str)
                clients_list = [client.strip() for client in client_matches if client.strip()]
                # If regex doesn't work well, fallback to simple split by numbers
                if not clients_list:
                    # Alternative: split by pattern like "1. ", "2. ", etc.
                    parts = re.split(r'\d+\.\s*', clients_str)
                    clients_list = [part.strip() for part in parts if part.strip() and not part.strip().isdigit()]
            
            # Use actual parsed client count instead of CSV value (to handle duplicates)
            actual_client_count = len(clients_list)
            
            # Format pod name (e.g., "1" -> "Pod 1" or keep as is)
            # Use numeric pod names directly (Pod 1, Pod 2, Pod 3, Pod 4)
            formatted_pod_name = f"Pod {pod_name}"
            
            pods[formatted_pod_name] = {
                'lead': lead_name,
                'members': all_members,
                'client_count': actual_client_count,  # Use actual parsed count
                'clients': clients_list,  # Return as array
                'clients_raw': clients_str  # Keep raw string as backup
            }
        
        print(f"Processed {len(pods)} pods: {list(pods.keys())}")
        response_data = {
            'pods': pods
        }
        print(f"Returning response with {len(pods)} pods")
        return jsonify(response_data)
    except Exception as e:
        import traceback
        return jsonify({
            'error': str(e),
            'traceback': traceback.format_exc()
        }), 500
